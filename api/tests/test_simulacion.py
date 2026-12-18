from simulacion import Simulacion

PROGRAMAS = [   # los tres de main.py de la etapa 06
    {"nombre": "prg1.exe", "instrucciones": [{"tipo": "CPU", "cantidad": 2}, {"tipo": "IO"},
                                             {"tipo": "CPU", "cantidad": 3}, {"tipo": "IO"},
                                             {"tipo": "CPU", "cantidad": 2}]},
    {"nombre": "prg2.exe", "instrucciones": [{"tipo": "CPU", "cantidad": 7}]},
    {"nombre": "prg3.exe", "instrucciones": [{"tipo": "CPU", "cantidad": 4}, {"tipo": "IO"},
                                             {"tipo": "CPU", "cantidad": 1}]},
]
FCFS = {"memoria": 32, "frameSize": 4, "scheduler": "FCFS", "programas": PROGRAMAS}


def ticksRunning(estado, pid):
    fila = next(g for g in estado["gantt"] if g["pid"] == pid)
    return [t for t, e in enumerate(fila["estados"]) if e == "Running"]


def test_gantt_conocido_de_fcfs():
    estado = Simulacion(FCFS).paso(2000)

    assert estado["terminada"] and estado["tick"] == 26
    assert estado["metricas"]["pageFaults"] == 7
    assert ticksRunning(estado, 2) == list(range(3, 11))
    assert ticksRunning(estado, 3) == list(range(11, 16)) + [20, 21]
    assert [p["estado"] for p in estado["pcbs"]] == ["Terminated"] * 3
    assert all(e["tipo"] != "#STAT" for e in estado["eventos"])


def test_dos_simulaciones_intercaladas_dan_lo_mismo_que_solas():
    rr = {**FCFS, "scheduler": "RR", "quantum": 2}
    solaA, solaB = Simulacion(FCFS).paso(2000), Simulacion(rr).paso(2000)

    a, b = Simulacion(FCFS), Simulacion(rr)
    while not (a.terminada and b.terminada):
        estadoA, estadoB = a.paso(), b.paso()

    assert estadoA == solaA
    assert estadoB == solaB


def test_round_robin_con_3_frames_termina():
    estado = Simulacion({**FCFS, "memoria": 12, "scheduler": "RR", "quantum": 3}).paso(2000)

    assert estado["terminada"]
    assert len(estado["frames"]) == 3
