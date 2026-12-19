"""Adaptador entre el simulador de la etapa 06 (api/simulador/) y la API."""

import sys
import threading
from collections import deque
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / "simulador"))  # so.py usa "import hardware", no imports de paquete

import hardware
from hardware import ASM, STAT_INTERRUPTION_TYPE, Hardware
from so import (
    FifoVictimSelector,
    Kernel,
    LruVictimSelector,
    Program,
    SegundaOportunidadVictimSelector,
    schedulerFCFS,
    schedulerPrioridad,
    schedulerRR,
    schedulerSJF,
)

hardware.sleep = lambda segundos: None  # el clock duerme 1s por tick; acá avanzamos a demanda

SCHEDULERS = {
    "FCFS": lambda quantum: schedulerFCFS(),
    "RR": lambda quantum: schedulerRR(quantum),
    "PrNEx": lambda quantum: schedulerPrioridad(expropiativo=False),
    "PrEx": lambda quantum: schedulerPrioridad(expropiativo=True),
    "SJF": lambda quantum: schedulerSJF(),
}

VICTIMAS = {
    "FIFO": lambda mmu: FifoVictimSelector(),
    "LRU": LruVictimSelector,
    "SC": SegundaOportunidadVictimSelector,
}


def instrucciones(programa):
    lista = []
    for i in programa["instrucciones"]:
        cantidad = i.get("cantidad", 1)
        lista += ASM.CPU(cantidad) if i["tipo"] == "CPU" else [ASM.IO()] * cantidad
    return lista


class Simulacion:
    def __init__(self, config):
        self.hw = Hardware()
        self.hw.setup(config["memoria"])
        self.tick = 0
        self.eventos = deque(maxlen=50)
        # cada simulación tiene su hardware, así que distintas simulaciones corren en paralelo;
        # este lock solo evita que dos pedidos (HTTP y WebSocket) avancen la misma a la vez
        self._lock = threading.Lock()

        manejar = self.hw.interruptVector.handle

        def registrar(irq):
            if irq.type != STAT_INTERRUPTION_TYPE:
                self.eventos.append({"tick": self.tick, "tipo": irq.type, "parametros": irq.parameters})
            manejar(irq)

        self.hw.interruptVector.handle = registrar

        scheduler = SCHEDULERS[config["scheduler"]](config.get("quantum"))
        victima = VICTIMAS[config.get("victima", "FIFO")](self.hw.mmu)
        self.kernel = Kernel(self.hw, scheduler=scheduler, frameSize=config["frameSize"], victimSelector=victima)
        for p in config["programas"]:
            path = "C:/" + p["nombre"]
            self.kernel.fileSystem.write(path, Program(p["nombre"], instrucciones(p)))
            self.kernel.run(path, p.get("prioridad"))
        # todos llegan en el tick 0: guardamos los PCB acá porque el kernel los saca de pcbTable al terminar
        self.pcbs = list(self.kernel.pcbTable._table.values())

    @property
    def terminada(self):
        return not self.kernel.pcbTable._table

    def paso(self, n=1):
        with self._lock:
            for _ in range(n):
                if self.terminada:
                    break
                self.hw.clock.tick(self.tick)
                self.tick += 1
            return self._estado()

    def estado(self):
        with self._lock:
            return self._estado()

    def _estado(self):
        k, hw = self.kernel, self.hw
        diagrama = k.diagrama.table  # (tick, pid) -> estado, anotado en cada #STAT
        gantt = [
            {"pid": pcb.pid, "estados": [diagrama.get((t, pcb.pid)) for t in range(self.tick)]} for pcb in self.pcbs
        ]
        ticksOcupados = len({t for (t, _), e in diagrama.items() if e == "Running"})
        return {
            "tick": self.tick,
            "terminada": self.terminada,
            "cpu": {"pc": hw.cpu.pc, "ir": hw.cpu._ir, "pid": k.runningPCB.pid if k.runningPCB else None},
            "readyQueue": [pcb.pid for pcb in k.scheduler.readyQueue],
            "io": {
                "pid": k.ioDeviceController._currentPCB.pid if k.ioDeviceController._currentPCB else None,
                "cola": [par["pcb"].pid for par in k.ioDeviceController._waiting_queue],
            },
            "frames": [self._frame(f) for f in range(hw.memory.size // hw.mmu.frameSize)],
            "memoria": list(hw.memory._cells),
            "pcbs": [self._pcb(pcb, fila["estados"]) for pcb, fila in zip(self.pcbs, gantt)],
            "gantt": gantt,
            "metricas": {
                "pageFaults": k.pageFaultCount,
                "usoCpu": round(100 * ticksOcupados / self.tick) if self.tick else 0,
            },
            "eventos": list(self.eventos),
        }

    def _frame(self, frame):
        pid, pagina = self.kernel.memoryManager._framesUsados.get(frame, (None, None))
        return {"frame": frame, "pid": pid, "pagina": pagina}

    def _pcb(self, pcb, estados):
        terminado = pcb.state == "Terminated"
        # llegan en el tick 0 y el kill ocurre en su último tick Running
        ultimoTick = max(t for t, e in enumerate(estados) if e == "Running") if terminado else None
        return {
            "pid": pcb.pid,
            "programa": pcb.path,
            "estado": pcb.state,
            "pc": pcb.pc,
            "prioridad": pcb.priority,
            # el kill libera los frames pero no limpia la pageTable del PCB
            "pageTable": {pag: (v[0] if v and not terminado else None) for pag, v in pcb.pageTable.items()},
            "turnaround": ultimoTick + 1 if terminado else None,
            "espera": estados.count("Ready"),
        }
