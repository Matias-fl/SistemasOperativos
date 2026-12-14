# Simulador de Sistema Operativo

Simulador educativo de un sistema operativo escrito en Python, construido de forma incremental a lo largo de la materia **Sistemas Operativos** de la **Universidad Nacional de Quilmes (UNQ)**.

Cada trabajo práctico parte del anterior y agrega una pieza del SO: interrupciones, multiprogramación, planificación de CPU, paginación y, por último, paginación bajo demanda con reemplazo de páginas.

---

## Cómo ejecutarlo

Requiere **Python 3.8+**.

```bash
git clone https://github.com/Matias-fl/SistemasOperativos.git
cd SistemasOperativos
pip install -r requirements.txt

# Correr la última versión del simulador
cd 06-paginacion-bajo-demanda
python main.py

# Correr los tests
python -m pytest
```

Cada carpeta es una versión completa y ejecutable del simulador: se puede entrar a cualquiera y correr su `main.py` para ver cómo funcionaba el SO en esa etapa.

---

## Estructura del repositorio

```
SistemasOperativos/
├── 01-simulador-basico/          # Programa, CPU, memoria y ejecución por lotes
├── 02-clock-e-interrupciones/    # Clock, vector de interrupciones, #KILL
├── 03-multiprogramacion/         # MMU, dispositivos de I/O, PCB, ready queue
├── 04-planificacion-cpu/         # Schedulers, aging y diagrama de Gantt
├── 05-paginacion/                # Memory Manager, File System, tablas de páginas
├── 06-paginacion-bajo-demanda/   # Page faults y selección de víctima
├── requirements.txt
└── README.md
```

Dentro de cada etapa:

| Archivo | Contenido |
|---------|-----------|
| `hardware.py` | Hardware emulado: CPU, memoria, MMU, clock, timer, dispositivos de I/O y vector de interrupciones |
| `so.py` | El sistema operativo: kernel, handlers de interrupciones, PCB, schedulers, loader, dispatcher, memory manager |
| `main.py` | Arranca el hardware, bootea el kernel y ejecuta los programas de ejemplo |
| `log.py` | Configuración del logger |
| `README.md` | Consigna de la práctica |
| `enunciado.pdf` | Diapositivas del enunciado |
| `test_so.py` | Tests automáticos (solo en la etapa 06) |

---

## Recorrido por etapas

### 01 · Simulador básico
Modelado de un **programa** como lista de instrucciones (`CPU`, `IO`, `EXIT`), una **CPU** que hace fetch/execute y una **memoria** de celdas. El SO carga un programa en memoria y lo ejecuta; se agregó la ejecución de un **lote (batch)** de programas en orden.

### 02 · Clock e interrupciones
El hardware pasa a tener un **clock** que envía ticks de forma continua y un **vector de interrupciones** donde el SO registra sus handlers. Se implementó el handler de **`#KILL`** para que la máquina se apague recién cuando termina el último programa del lote.

### 03 · Multiprogramación
La CPU accede a memoria a través de una **MMU** (direcciones lógicas → físicas) y aparecen los **dispositivos de I/O** con su controlador y cola de espera. Se implementaron **Loader, Dispatcher, PCB, tabla de PCBs y ready queue**, y las interrupciones **`#NEW`, `#IO_IN`, `#IO_OUT` y `#KILL`**, de modo que varios procesos conviven en memoria y la CPU no queda ociosa mientras uno espera I/O.

### 04 · Planificación de CPU
Componente **Scheduler** intercambiable "en frío", con cuatro algoritmos:

| Algoritmo | Expropiativo | Detalle |
|-----------|:---:|---------|
| FCFS | No | Orden de llegada |
| Round Robin | Sí | Quantum configurable mediante el timer (`#TIMEOUT`) |
| Prioridad | No | Con aging |
| Prioridad | Sí | Con aging; expropia al llegar un proceso más prioritario |

Además, con la interrupción **`#STAT`** se registra qué proceso corre en cada tick y se imprime el **diagrama de Gantt** al finalizar.

### 05 · Paginación
Un **Memory Manager** administra los frames libres, un **File System** guarda los programas por ruta y el **Loader** carga todas las páginas del programa en frames. El **Dispatcher** carga la tabla de páginas del proceso en la MMU en cada cambio de contexto, y `#KILL` libera los frames al terminar.

### 06 · Paginación bajo demanda
El Loader ya no carga nada: crea la tabla de páginas vacía. Cuando la MMU encuentra una página no residente lanza **`#PAGE_FAULT`**, y el handler busca un frame libre, copia la página desde el File System y actualiza la tabla. Si no hay frames libres, el Memory Manager elige una **víctima con algoritmo FIFO**. Si la página desalojada fue modificada (bit *dirty*), primero se guarda en un área de **swap** dentro del File System, y se recupera de ahí en el próximo page fault.

En esta etapa el `Kernel` recibe por parámetro el scheduler, el tamaño de frame y el algoritmo de selección de víctima, y se agregaron **tests con pytest** (`test_so.py`) para la planificación, el aging y el swap.

---

## Arquitectura

```mermaid
flowchart LR
    subgraph HW[Hardware]
        Clock --> Timer --> CPU
        Clock --> IO[I/O Device]
        CPU --> MMU --> Mem[Memoria]
        IV[Interrupt Vector]
    end
    subgraph SO[Sistema Operativo]
        H[Interrupt Handlers]
        H --> Sch[Scheduler]
        H --> Disp[Dispatcher]
        H --> Load[Loader]
        H --> MM[Memory Manager]
        H --> PCBT[PCB Table]
        H --> IOC[I/O Controller]
        Load --> FS[File System]
    end
    CPU -- "#KILL #IO_IN" --> IV
    MMU -- "#PAGE_FAULT" --> IV
    Timer -- "#TIMEOUT" --> IV
    IO -- "#IO_OUT" --> IV
    IV --> H
```

---

## Ejemplo de ejecución

Con los tres programas de `main.py` y el scheduler FCFS, el diagrama de Gantt resultante (resumido) es:

```
tick   0         1         2
       01234567890123456789012345
P1     ---www..........----www---
P2     ...--------
P3     ...........-----www.--

- Running   . Ready   w Waiting
```

- P1 corre hasta su primera instrucción de I/O (tick 2) y la CPU pasa a P2.
- En el tick 22 la CPU queda ociosa: P3 ya terminó, P1 está esperando el dispositivo de I/O y no hay nadie en la ready queue.

Para probar otro algoritmo, cambiar el scheduler que recibe el `Kernel` en `main.py`:

```python
kernel = Kernel(scheduler=schedulerRR(3), frameSize=4, victimSelector=FifoVictimSelector())
kernel = Kernel(scheduler=schedulerPrioridad(expropiativo=True))
```

---

## Tecnologías

- Python 3
- [`tabulate`](https://pypi.org/project/tabulate/) para imprimir tablas y el diagrama de Gantt
- [`pytest`](https://pypi.org/project/pytest/) para los tests

---

## Autor

**Matías Flores** · [GitHub](https://github.com/Matias-fl)

Proyecto con fines educativos, basado en el emulador provisto por la cátedra de Sistemas Operativos (UNQ).
