import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

import main
from main import EJEMPLOS, app

cliente = TestClient(app)
FCFS = EJEMPLOS[0]["config"]


@pytest.fixture(autouse=True)
def almacenVacio():
    main.simulaciones.clear()


def crear(config=FCFS):
    respuesta = cliente.post("/simulaciones", json=config)
    assert respuesta.status_code == 201
    return respuesta.json()["id"]


def test_crear_devuelve_id_y_estado_del_tick_0():
    respuesta = cliente.post("/simulaciones", json=FCFS).json()
    assert respuesta["estado"]["tick"] == 0
    assert respuesta["estado"]["cpu"]["pid"] == 1


def test_consultar_no_avanza():
    id = crear()
    assert cliente.get(f"/simulaciones/{id}").json()["tick"] == 0
    assert cliente.get(f"/simulaciones/{id}").json()["tick"] == 0


def test_paso_avanza_n_ticks_hasta_100():
    id = crear()
    assert cliente.post(f"/simulaciones/{id}/paso").json()["tick"] == 1
    assert cliente.post(f"/simulaciones/{id}/paso?n=5").json()["tick"] == 6
    assert cliente.post(f"/simulaciones/{id}/paso?n=101").status_code == 422


def test_correr_hasta_el_final():
    estado = cliente.post(f"/simulaciones/{crear()}/correr").json()
    assert estado["terminada"] and estado["tick"] == 26


def test_borrar_y_despues_404():
    id = crear()
    assert cliente.delete(f"/simulaciones/{id}").status_code == 204
    respuesta = cliente.get(f"/simulaciones/{id}")
    assert respuesta.status_code == 404
    assert respuesta.json()["detail"] == "La simulación no existe o venció"


def test_vencida_da_404(monkeypatch):
    id = crear()
    main.simulaciones[id].ultimoUso -= main.VENCIMIENTO + 1
    assert cliente.get(f"/simulaciones/{id}").status_code == 404


def test_lleno_da_503(monkeypatch):
    monkeypatch.setattr(main, "MAXIMO", 1)
    crear()
    assert cliente.post("/simulaciones", json=FCFS).status_code == 503


@pytest.mark.parametrize(
    "cambio, mensaje",
    [
        (
            {"scheduler": "PrEx", "programas": [{"nombre": "a", "instrucciones": [{"tipo": "CPU"}]}]},
            "Con un scheduler de prioridad todos los programas necesitan prioridad",
        ),
        ({"memoria": 2, "frameSize": 4}, "La memoria tiene que alcanzar para al menos un frame"),
        ({"frameSize": 0}, "Tiene que ser mayor o igual a 1"),
        ({"programas": []}, "Tiene que tener al menos 1 elementos"),
    ],
)
def test_datos_invalidos_dan_422_en_espanol(cambio, mensaje):
    respuesta = cliente.post("/simulaciones", json={**FCFS, **cambio})
    assert respuesta.status_code == 422
    assert respuesta.json()["detail"][0]["msg"] == mensaje


def test_ejemplos_se_pueden_crear_y_correr():
    ejemplos = cliente.get("/ejemplos").json()
    assert len(ejemplos) == 2
    for ejemplo in ejemplos:
        assert cliente.post(f"/simulaciones/{crear(ejemplo['config'])}/correr").json()["terminada"]


def test_websocket_paso_play_pausa_y_corte_al_terminar():
    id = crear()
    with cliente.websocket_connect(f"/simulaciones/{id}/ws") as ws:
        ws.send_json({"accion": "paso"})
        assert ws.receive_json()["tick"] == 1
        ws.send_text("no es json")
        assert "error" in ws.receive_json()
        ws.send_json({"accion": "play", "velocidad": 1})  # se lleva al mínimo de 50 ms
        assert ws.receive_json()["tick"] == 2
        ws.send_json({"accion": "play", "velocidad": 50})
        ws.send_json({"accion": "pausa"})  # llega antes de los 50 ms: no avanza
        ws.send_json({"accion": "paso"})
        assert ws.receive_json()["tick"] == 3
        ws.send_json({"accion": "play", "velocidad": 50})
        while not (estado := ws.receive_json())["terminada"]:
            pass
        assert estado["tick"] == 26
        with pytest.raises(WebSocketDisconnect):
            ws.receive_json()


def test_websocket_de_simulacion_inexistente_se_cierra():
    with cliente.websocket_connect("/simulaciones/nada/ws") as ws, pytest.raises(WebSocketDisconnect) as error:
        ws.receive_json()
    assert error.value.code == 4404
