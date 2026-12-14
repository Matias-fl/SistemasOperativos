import pytest

import hardware
from hardware import *
from so import *


@pytest.fixture
def nuevoKernel(monkeypatch):
    monkeypatch.setattr(hardware, "sleep", lambda segundos: None)  # do_ticks sin esperar 1s por tick

    def crear(memoria=32, **config):
        HARDWARE.setup(memoria)
        return Kernel(**config)
    return crear


def ejecutar(kernel, nombre, instrucciones, prioridad=None):
    path = "C:/" + nombre
    kernel.fileSystem.write(path, Program(nombre, instrucciones))
    kernel.run(path, prioridad)
    return next(pcb for pcb in kernel.pcbTable._table.values() if pcb.path == path)


def test_fcfs_termina_todo_y_el_gantt_registra_los_tres_estados(nuevoKernel):
    kernel = nuevoKernel()
    ejecutar(kernel, "prg1.exe", [ASM.CPU(2), ASM.IO(), ASM.CPU(3), ASM.IO(), ASM.CPU(2)])
    ejecutar(kernel, "prg2.exe", [ASM.CPU(7)])
    ejecutar(kernel, "prg3.exe", [ASM.CPU(4), ASM.IO(), ASM.CPU(1)])

    HARDWARE.clock.do_ticks(40)

    assert kernel.pcbTable._table == {}
    assert set(kernel.diagrama.table.values()) == {"Running", "Ready", "Waiting"}


@pytest.mark.parametrize("expropiativo", [True, False])
def test_prioridad_expropia_solo_si_es_expropiativo(nuevoKernel, expropiativo):
    kernel = nuevoKernel(scheduler=schedulerPrioridad(expropiativo=expropiativo))
    baja = ejecutar(kernel, "baja.exe", [ASM.CPU(6)], prioridad=4)
    HARDWARE.clock.do_ticks(2)
    alta = ejecutar(kernel, "alta.exe", [ASM.CPU(2)], prioridad=1)

    if expropiativo:
        assert kernel.runningPCB is alta
        assert baja.state == "Ready" and baja.pc == 2  # retoma donde quedo
    else:
        assert kernel.runningPCB is baja
        assert alta.state == "Ready"

    HARDWARE.clock.do_ticks(20)
    assert kernel.pcbTable._table == {}


def test_aging_no_baja_de_cero():
    scheduler = schedulerPrioridad()
    pcb = PCB("x", 1)
    scheduler.add(pcb)
    for _ in range(schedulerPrioridad.TICKS_AGING * 5):
        scheduler.checkTick()
    assert pcb.priorityTemp == 0


def test_pagina_dirty_va_a_swap_y_vuelve(nuevoKernel):
    kernel = nuevoKernel(memoria=8, frameSize=4)  # 2 frames
    pcb = ejecutar(kernel, "largo.exe", [ASM.CPU(11)])  # 3 paginas
    HARDWARE.clock.do_ticks(1)

    frame, _ = pcb.pageTable[0]
    HARDWARE.memory.write(frame * 4 + 3, "MARCA")  # simula una escritura en la pagina 0
    pcb.pageTable[0] = (frame, True)

    HARDWARE.clock.do_ticks(8)  # la pagina 2 desaloja a la 0 (FIFO)
    assert pcb.pageTable[0] is None
    assert kernel.fileSystem.read(swapPath(pcb.pid, 0))[3] == "MARCA"

    HARDWARE.interruptVector.handle(IRQ(PAGE_FAULT_INTERRUPTION_TYPE, 0))
    frame, _ = pcb.pageTable[0]
    assert HARDWARE.memory.read(frame * 4 + 3) == "MARCA"
