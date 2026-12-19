from simulacion import Simulacion

PROGRAMAS = [  # los tres de main.py de la etapa 06
    {
        "nombre": "prg1.exe",
        "instrucciones": [
            {"tipo": "CPU", "cantidad": 2},
            {"tipo": "IO"},
            {"tipo": "CPU", "cantidad": 3},
            {"tipo": "IO"},
            {"tipo": "CPU", "cantidad": 2},
        ],
    },
    {"nombre": "prg2.exe", "instrucciones": [{"tipo": "CPU", "cantidad": 7}]},
    {
        "nombre": "prg3.exe",
        "instrucciones": [{"tipo": "CPU", "cantidad": 4}, {"tipo": "IO"}, {"tipo": "CPU", "cantidad": 1}],
    },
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


def test_simulaciones_en_hilos_paralelos_dan_lo_mismo_que_solas():
    from concurrent.futures import ThreadPoolExecutor

    configs = [
        FCFS,
        {**FCFS, "scheduler": "RR", "quantum": 2},
        {**FCFS, "memoria": 8, "scheduler": "RR", "quantum": 3},
    ] * 4
    solas = [Simulacion(c).paso(2000) for c in configs]

    def correrDeAUnTick(config):  # de a un tick para que los hilos se intercalen todo lo posible
        sim = Simulacion(config)
        while not sim.terminada:
            estado = sim.paso()
        return estado

    with ThreadPoolExecutor(len(configs)) as pool:
        assert list(pool.map(correrDeAUnTick, configs)) == solas


def test_sjf_elige_la_proxima_rafaga_mas_corta():
    estado = Simulacion({**FCFS, "scheduler": "SJF"}).paso(2000)

    # en el tick 3 esperan P2 (ráfaga de 8) y P3 (ráfaga de 5): va P3
    assert ticksRunning(estado, 3) == [3, 4, 5, 6, 7, 12, 13]
    assert ticksRunning(estado, 2) == list(range(14, 22))
    assert estado["terminada"]


def test_victimas_lru_y_segunda_oportunidad():
    from types import SimpleNamespace

    from so import LruVictimSelector, SegundaOportunidadVictimSelector

    # frames cargados en orden 0, 1, 2; después se accedió al 0, al 2 y al 1, en ese orden
    mmu = SimpleNamespace(ultimoUso={0: 4, 2: 5, 1: 6}, referenciado={0, 1})
    lru, sc = LruVictimSelector(mmu), SegundaOportunidadVictimSelector(mmu)
    for frame in (0, 1, 2):
        lru.addFrame(frame)
        sc.addFrame(frame)

    assert lru.selectVictim() == 0  # el usado hace más tiempo
    assert sc.selectVictim() == 2  # 0 y 1 tienen el bit en 1: se les baja y pasan al final
    assert mmu.referenciado == set()
    assert sc.selectVictim() == 0  # ahora sin bits, vuelve a ser FIFO


def test_algoritmos_de_victima_terminan_y_dan_distintos_page_faults():
    config = {**FCFS, "memoria": 12, "scheduler": "RR", "quantum": 3}
    pf = {v: Simulacion({**config, "victima": v}).paso(2000)["metricas"]["pageFaults"] for v in ("FIFO", "LRU", "SC")}

    assert len(set(pf.values())) > 1
