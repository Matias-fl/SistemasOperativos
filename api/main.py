"""API del simulador: endpoints HTTP, validación y WebSocket del modo reproducir."""

import asyncio
import json
import time
import uuid
from typing import Literal

from fastapi import FastAPI, HTTPException, Query, Request, WebSocket, WebSocketDisconnect
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, model_validator

from simulacion import Simulacion

VENCIMIENTO = 30 * 60  # segundos sin uso
MAXIMO = 100
TOPE_CORRER = 2000

app = FastAPI(title="API del simulador de SO")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"], allow_methods=["*"], allow_headers=["*"])


# ---- 2.1 modelos de lo que manda el frontend ----


class Instruccion(BaseModel):
    tipo: Literal["CPU", "IO"]
    cantidad: int = Field(1, ge=1, le=50)


class Programa(BaseModel):
    nombre: str = Field(min_length=1, max_length=30)
    instrucciones: list[Instruccion] = Field(min_length=1, max_length=50)
    prioridad: int | None = Field(None, ge=0, le=5)  # 0 es la más alta


class Configuracion(BaseModel):
    memoria: int = Field(ge=1, le=256)
    frameSize: int = Field(ge=1, le=16)
    scheduler: Literal["FCFS", "RR", "PrNEx", "PrEx", "SJF"]
    quantum: int = Field(3, ge=1, le=20)
    victima: Literal["FIFO", "LRU", "SC"] = "FIFO"  # selección de víctima; SC es segunda oportunidad
    programas: list[Programa] = Field(min_length=1, max_length=10)

    @model_validator(mode="after")
    def coherente(self):
        if self.memoria < self.frameSize:
            raise ValueError("La memoria tiene que alcanzar para al menos un frame")
        if self.scheduler.startswith("Pr") and any(p.prioridad is None for p in self.programas):
            raise ValueError("Con un scheduler de prioridad todos los programas necesitan prioridad")
        return self


# ---- 2.4 errores 422 en español, conservando loc para marcar el campo ----

MENSAJES = {
    "missing": "Campo obligatorio",
    "greater_than_equal": "Tiene que ser mayor o igual a {ge}",
    "less_than_equal": "Tiene que ser menor o igual a {le}",
    "too_short": "Tiene que tener al menos {min_length} elementos",
    "too_long": "Tiene que tener como máximo {max_length} elementos",
    "string_too_short": "Tiene que tener al menos {min_length} caracteres",
    "string_too_long": "Tiene que tener como máximo {max_length} caracteres",
    "literal_error": "Tiene que ser uno de: {expected}",
    "int_parsing": "Tiene que ser un número entero",
}


@app.exception_handler(RequestValidationError)
async def errorDeValidacion(request: Request, exc: RequestValidationError):
    detalle = [
        {
            "loc": e["loc"],
            "msg": MENSAJES[e["type"]].format(**e.get("ctx", {}))
            if e["type"] in MENSAJES
            else e["msg"].removeprefix("Value error, "),
        }
        for e in exc.errors()
    ]
    return JSONResponse(status_code=422, content={"detail": detalle})


# ---- 2.2 almacén en memoria ----

simulaciones: dict[str, Simulacion] = {}


def limpiarVencidas():
    ahora = time.monotonic()
    for id, sim in list(simulaciones.items()):
        if ahora - sim.ultimoUso > VENCIMIENTO:
            simulaciones.pop(id, None)


def obtener(id):
    limpiarVencidas()
    sim = simulaciones.get(id)
    if sim is None:
        raise HTTPException(404, "La simulación no existe o venció")
    sim.ultimoUso = time.monotonic()
    return sim


# ---- 2.3 endpoints ----


@app.post("/simulaciones", status_code=201)
def crear(config: Configuracion):
    limpiarVencidas()
    if len(simulaciones) >= MAXIMO:
        raise HTTPException(503, "El servidor está lleno, probá de nuevo en unos minutos")
    sim = Simulacion(config.model_dump())
    sim.ultimoUso = time.monotonic()
    id = uuid.uuid4().hex
    simulaciones[id] = sim
    return {"id": id, "estado": sim.estado()}


@app.get("/simulaciones/{id}")
def consultar(id: str):
    return obtener(id).estado()


@app.post("/simulaciones/{id}/paso")
def paso(id: str, n: int = Query(1, ge=1, le=100)):
    return obtener(id).paso(n)


@app.post("/simulaciones/{id}/correr")
def correr(id: str):
    return obtener(id).paso(TOPE_CORRER)


@app.delete("/simulaciones/{id}", status_code=204)
def borrar(id: str):
    obtener(id)
    simulaciones.pop(id, None)


# ---- 2.7 ejemplos ----

PROGRAMAS_MAIN = [  # los tres de main.py de la etapa 06
    {
        "nombre": "prg1.exe",
        "prioridad": 3,
        "instrucciones": [
            {"tipo": "CPU", "cantidad": 2},
            {"tipo": "IO"},
            {"tipo": "CPU", "cantidad": 3},
            {"tipo": "IO"},
            {"tipo": "CPU", "cantidad": 2},
        ],
    },
    {"nombre": "prg2.exe", "prioridad": 1, "instrucciones": [{"tipo": "CPU", "cantidad": 7}]},
    {
        "nombre": "prg3.exe",
        "prioridad": 2,
        "instrucciones": [{"tipo": "CPU", "cantidad": 4}, {"tipo": "IO"}, {"tipo": "CPU", "cantidad": 1}],
    },
]

EJEMPLOS = [
    {
        "nombre": "Tres programas con FCFS",
        "config": {"memoria": 32, "frameSize": 4, "scheduler": "FCFS", "quantum": 3, "programas": PROGRAMAS_MAIN},
    },
    {
        "nombre": "Poca memoria con Round Robin (hay reemplazos)",
        "config": {"memoria": 8, "frameSize": 4, "scheduler": "RR", "quantum": 2, "programas": PROGRAMAS_MAIN},
    },
]


@app.get("/ejemplos")
def ejemplos():
    return EJEMPLOS


# ---- 2.6 WebSocket del modo reproducir ----


@app.websocket("/simulaciones/{id}/ws")
async def reproducir(websocket: WebSocket, id: str):
    await websocket.accept()
    try:
        sim = obtener(id)
    except HTTPException as e:
        await websocket.close(code=4404, reason=e.detail)
        return

    # cancelar un receive por timeout puede perder el mensaje que llegaba; cancelar un Queue.get no pierde nada
    cola = asyncio.Queue()

    async def leer():
        try:
            while True:
                await cola.put(await websocket.receive_text())
        except WebSocketDisconnect:
            await cola.put(None)

    lector = asyncio.create_task(leer())
    reproduciendo, velocidad = False, 500
    try:
        while True:
            try:
                espera = velocidad / 1000 if reproduciendo else None
                texto = await asyncio.wait_for(cola.get(), espera)
                if texto is None:  # el cliente cerró
                    return
                mensaje = json.loads(texto)
                accion = mensaje.get("accion")
                if accion == "play":
                    velocidad = max(50, int(mensaje.get("velocidad", 500)))
            except TimeoutError:
                accion = "paso"  # pasó el intervalo del modo play: toca el próximo tick
            except (ValueError, TypeError, AttributeError):  # JSON inválido, no es un objeto o velocidad no numérica
                await websocket.send_json({"error": "Mensaje inválido"})
                continue

            if accion == "play":
                reproduciendo = True
            elif accion == "pausa":
                reproduciendo = False
            elif accion == "paso":
                sim.ultimoUso = time.monotonic()
                estado = await asyncio.to_thread(
                    sim.paso
                )  # el lock se toma en otro hilo: nunca await con el lock tomado
                await websocket.send_json(estado)
                if estado["terminada"]:
                    await websocket.close()
                    return
            else:
                await websocket.send_json({"error": "Acción desconocida: se espera play, pausa o paso"})
    except WebSocketDisconnect:
        pass
    finally:
        lector.cancel()
