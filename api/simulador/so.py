#!/usr/bin/env python

from hardware import *
import log



## emulates a compiled program
class Program():

    def __init__(self, name, instructions):
        self._name = name
        self._instructions = self.expand(instructions)

    @property
    def name(self):
        return self._name

    @property
    def instructions(self):
        return self._instructions

    def addInstr(self, instruction):
        self._instructions.append(instruction)

    def expand(self, instructions):
        expanded = []
        for i in instructions:
            if isinstance(i, list):
                ## is a list of instructions
                expanded.extend(i)
            else:
                ## a single instr (a String)
                expanded.append(i)

        ## now test if last instruction is EXIT
        ## if not... add an EXIT as final instruction
        last = expanded[-1]
        if not ASM.isEXIT(last):
            expanded.append(INSTRUCTION_EXIT)

        return expanded

    def __repr__(self):
        return "Program({name}, {instructions})".format(name=self._name, instructions=self._instructions)




## emulates an Input/Output device controller (driver)
class IoDeviceController():

    def __init__(self, device):
        self._device = device
        self._waiting_queue = []
        self._currentPCB = None

    def runOperation(self, pcb, instruction):
        pair = {'pcb': pcb, 'instruction': instruction}
        # append: adds the element at the end of the queue
        self._waiting_queue.append(pair)
        # try to send the instruction to hardware's device (if is idle)
        self.__load_from_waiting_queue_if_apply()

    def getFinishedPCB(self):
        finishedPCB = self._currentPCB
        self._currentPCB = None
        self.__load_from_waiting_queue_if_apply()
        return finishedPCB

    def __load_from_waiting_queue_if_apply(self):
        if (len(self._waiting_queue) > 0) and self._device.is_idle:
            ## pop(): extracts (deletes and return) the first element in queue
            pair = self._waiting_queue.pop(0)
            pcb = pair['pcb']
            instruction = pair['instruction']
            self._currentPCB = pcb
            self._device.execute(instruction)


    def __repr__(self):
        return "IoDeviceController for {deviceID} running: {currentPCB} waiting: {waiting_queue}".format(deviceID=self._device.deviceId, currentPCB=self._currentPCB, waiting_queue=self._waiting_queue)

## emulates the  Interruptions Handlers
class AbstractInterruptionHandler():
    def __init__(self, kernel):
        self._kernel = kernel

    @property
    def kernel(self):
        return self._kernel

    def execute(self, irq):
        log.logger.error("-- EXECUTE MUST BE OVERRIDEN in class {classname}".format(classname=self.__class__.__name__))

class KillInterruptionHandler(AbstractInterruptionHandler):

    def execute(self, irq):
        # Obtenemos el PCB que estaba corriendo
        pcbQueMuere = self.kernel.runningPCB
        if pcbQueMuere is None:
            log.logger.info("Kill: no hay PCB corriendo.")
            return

        # Liberar frames que tenga en memoria
        framesUsados = []
        for val in pcbQueMuere.pageTable.values():
            if val is not None:
                (frame, isDirty) = val
                framesUsados.append(frame)

        if framesUsados:
            self.kernel.memoryManager.releaseFrames(framesUsados)

        pcbQueMuere.state = "Terminated"
        # quitarlo de la PCB table
        self.kernel.pcbTable.remove(pcbQueMuere.pid)
        self.kernel.dispatcher.save(pcbQueMuere)

        if not self.kernel.scheduler.isEmpty():
            nextPcb = self.kernel.scheduler.getNextPcb()
            nextPcb.state = "Running"
            self.kernel.dispatcher.load(nextPcb)
        elif not self.kernel.ioDeviceController._currentPCB is None:
            log.logger.info("Hay un proceso en waiting, esperar.")
        else:
            # Si no hay más procesos, apagamos hardware y mostramos diagrama
            log.logger.debug(self.kernel.pcbTable._table)
            self.kernel.hardware.switchOff()
            log.logger.debug(self.kernel.diagrama.table)
            self.kernel.diagrama.print_gantt()


class IoInInterruptionHandler(AbstractInterruptionHandler):

    def execute(self, irq):
        operation = irq.parameters

        pcb = self.kernel.runningPCB     ##guardo el pcb que estaba running
        pcb.state = "Waiting"            # ponemos el pcb que estaba running en waiting
        self.kernel.dispatcher.save(pcb) ##el distpacher se encarga de guardar la posicion y liberar la cpu
        
        
        self.kernel.ioDeviceController.runOperation(pcb, operation)
        log.logger.info(self.kernel.ioDeviceController)

        if not self.kernel.scheduler.isEmpty():
            nextPcb = self.kernel.scheduler.getNextPcb()
            nextPcb.state = "Running"
            self.kernel.dispatcher.load(nextPcb)


class IoOutInterruptionHandler(AbstractInterruptionHandler):

    def execute(self, irq):
        pcb = self.kernel.ioDeviceController.getFinishedPCB()
        self.kernel.cargarPcb(pcb)     
        log.logger.info(self.kernel.ioDeviceController)      


##NEW 
class NewIterruptionHandler(AbstractInterruptionHandler):
        def execute(self,irq):
            log.logger.debug(irq.parameters)
            ##crearPCB
            pcb = PCB(self.kernel.nuevoPid(), irq.parameters[0],irq.parameters[1])
            log.logger.debug(pcb)
            ##Cargar En Memoria y devolver pageTable
            pageTable = self.kernel.loader.load(pcb)
           
            
            pcb.setPageTable(pageTable)
            ##agregar pcb en la tablaPCB
            self.kernel.pcbTable.add(pcb)
            ##Si el cpu esta ocupado ponerlo en la readyQueue sino ponerlo en ejecucion/running
            self.kernel.cargarPcb(pcb)
            
            log.logger.info("\n Executing program: {name}".format(name=irq.parameters[0]))
            log.logger.debug(self.kernel.hardware)

            log.logger.debug(self.kernel.pcbTable._table)
            log.logger.debug(self.kernel.scheduler.readyQueue)
            log.logger.debug(f"Frames Dsp de asignarles al pcb: {self.kernel.memoryManager.framesLibres}")


class TimeoutInterruptionHandler(AbstractInterruptionHandler):

    def execute(self, irq):
        #  si hay un PCB corriendo y la readyQueue no está vacía
        if  self.kernel.runningPCB is not None and not self.kernel.scheduler.isEmpty():
            pcbRunning = self.kernel.runningPCB    #guardo el pcb que esta running y cambio su estado a ready
            pcbRunning.state = "Ready"
             # Guardo el  el pcbRunning y lo agrego a la ready queue 
            self.kernel.dispatcher.save(pcbRunning)
            self.kernel.scheduler.add(pcbRunning)

            # cargo el nextPCB de la ready queue
            nextPcb = self.kernel.scheduler.getNextPcb()
            nextPcb.state = "Running"
            self.kernel.dispatcher.load(nextPcb)
            log.logger.info(f"Timeout: PCB {pcbRunning.pid} expropiado. PCB {nextPcb.pid} en ejecución.")
        else:
            # Si no hay ningún PCB corriendo o la readyQueue está vacía, no hacer nada
            log.logger.info("Timeout: No hay PCB corriendo o la readyQueue está vacía.")



class StatInterruptionHandler(AbstractInterruptionHandler):
    
    def execute(self,irq):
        self.kernel.scheduler.checkTick()
        self.kernel.diagrama.checkTick()



## Page Fault Handler
class PageFaultInterruptionHandler(AbstractInterruptionHandler):

    def execute(self, irq):
        pageId = irq.parameters                # Página que causó el Page Fault
        pcb = self.kernel.runningPCB           # PCB que estaba en ejecución
        self.kernel.pageFaultCount += 1
        log.logger.info(f"[PAGE FAULT #{self.kernel.pageFaultCount}]  PCB {pcb.pid} necesita la página {pageId}")

        framesAsignados = self.kernel.memoryManager.alocFrames(1) #  pido un frame libre al MemoryManager 
        if not framesAsignados:
            log.logger.error("No hay frames libres para manejar Page Fault.")
            self.kernel.hardware.switchOff()
            return
        frame = framesAsignados[0] # Obtenemos el frame
        log.logger.info(f"Asignando Frame {frame} para la Página {pageId}")
        frameSize = self.kernel.hardware.mmu.frameSize
        # si la pagina fue a swap se trae de ahi, sino del programa en el filesystem
        pagina = self.kernel.fileSystem.read(swapPath(pcb.pid, pageId))
        if pagina is not None:
            log.logger.info(f"Swap in: página {pageId} del PCB {pcb.pid}")
        else:
            instructions = self.kernel.fileSystem.read(pcb.path).instructions
            pagina = instructions[pageId * frameSize:(pageId + 1) * frameSize]
        # Copiamos las instrucciones de esa página al frame designado
        for offset, instruction in enumerate(pagina):
            self.kernel.hardware.memory.write(frame * frameSize + offset, instruction)

        pcb.pageTable[pageId] = (frame, False) # actualizo la pagetable

        # Registrar en el MemoryManager el propietario de ese frame
        self.kernel.memoryManager.registerFrameUsados(frame, pcb.pid, pageId)
        self.kernel.hardware.mmu.setPageFrame(pageId, frame) # actualizo el tlb
        log.logger.info(f"Page Fault resuelto. PCB {pcb.pid} continúa ejecución.")

#####
class MemoryManager:
    def __init__(self, frameSize, kernel, victimSelector):
        kernel.hardware.mmu.frameSize = frameSize
        self._kernel = kernel
        self._cantFramesActuales = kernel.hardware.memory.size // kernel.hardware.mmu.frameSize
        self._framesLibres = [i for i in range(self._cantFramesActuales)]

        self._framesUsados = dict()
        self._victimSelector = victimSelector #algoritmo de selecion de victima

    @property
    def framesLibres(self):
        return self._framesLibres

    def alocFrames(self, number):
        frames = []
        for _ in range(number):
            if len(self._framesLibres) > 0:
                frame = self._framesLibres[0]
                self._framesLibres = self._framesLibres[1:]
            else:
                # si no hay frames libres, libero un frame 
                frame = self.liberarVictima()
            # Si consigue un frame, lo agrego a la lista de asignados
            if frame is not None:
                frames.append(frame)
        return frames

    def registerFrameUsados(self, frame, pid, pageId):
        self._framesUsados[frame] = (pid, pageId)
        self._victimSelector.addFrame(frame)

    def liberarVictima(self):
        frameVictima = self._victimSelector.selectVictim()
        if frameVictima is None:
            return None

        frameAsignado = self._framesUsados.pop(frameVictima, None)
        if frameAsignado is not None:
            pid, pageId = frameAsignado
            # Buscamos el PCB del proceso que usaba el frame
            pcbVictima = self._kernel.pcbTable.get(pid)
            if pcbVictima:
                entrada = pcbVictima.pageTable[pageId]
                if entrada is not None and entrada[1]:
                    # pagina dirty: se guarda en el swap antes de pisar el frame
                    frameSize = self._kernel.hardware.mmu.frameSize
                    pagina = [self._kernel.hardware.memory.read(frameVictima * frameSize + i) for i in range(frameSize)]
                    self._kernel.fileSystem.write(swapPath(pid, pageId), pagina)
                    log.logger.info(f"Swap out: página {pageId} del PCB {pid}")
                # Marcamos la página como no residente (ya no está cargada)
                pcbVictima.pageTable[pageId] = None
                # la TLB solo tiene las paginas del proceso corriendo
                if pcbVictima is self._kernel.runningPCB:
                    self._kernel.hardware.mmu.setPageFrame(pageId, None)

        # Devolvemos el frame sin pasarlo por la lista de libres: ya queda asignado
        return frameVictima

    def releaseFrames(self, lista):
        for frame in lista:
            # Eliminamos la referencia de uso si existe
            self._framesUsados.pop(frame, None)
            # Lo quitamos del selector de víctimas
            self._victimSelector.removeFrame(frame)
            # Lo agregamos a los libres
            if frame not in self._framesLibres:
                self._framesLibres.append(frame)


#############
class FileSystem:
    def __init__(self):
        self._disco = dict()

    @property
    def disco(self):
        return self._disco

    def write(self,path,instructions):
        self._disco[path] = instructions
    
    def read(self, path):
        return self._disco.get(path)


# shortcut: las paginas en swap de un proceso terminado no se borran, no molesta porque los pid no se repiten
def swapPath(pid, pageId):
    return f"swap/{pid}/{pageId}"



class DiagramGant:
    SIMBOLOS = {"Running": "-", "Ready": ".", "Waiting": "w"}

    def __init__(self,kernel):
        self._kernel = kernel
        self.table = dict()  # (tick, pid) -> estado; busqueda O(1) al armar el diagrama

    @property
    def kernel(self):
        return self._kernel

    def checkTick(self):
        tickActual = self.kernel.hardware.clock.currentTick
        for pcb in self.kernel.pcbTable._table.values():   ##registro el estado de cada proceso vivo en este tick
            self.table[(tickActual, pcb.pid)] = pcb.state

    def print_gantt(self):
        max_tick = max(tick for tick, _ in self.table)            ##maximo tick para el header
        pids = sorted(set(pid for _, pid in self.table))          ##Ordeno sin repeticion los pids
        tabla = []
        for pid in pids:
            fila = [f"P{pid}"]
            for tick in range(max_tick + 1):                      ## + 1 para contemplar el 0
                fila.append(self.SIMBOLOS.get(self.table.get((tick, pid)), " "))
            tabla.append(fila)
        headers = [f"{self.kernel.scheduler.name}"] +  [ t for t in range(max_tick + 1)]
        log.logger.info("\n" + tabulate(tabla, headers=headers, tablefmt="grid"))
        log.logger.info("- Running   . Ready   w Waiting")
        

##LOADER
class Loader:

    def __init__(self,kernel):
        self._kernel = kernel
        self._baseDir = 0

    @property
    def kernel(self):
        return self._kernel

    def load(self, pcb):
        pcbACargar = self.kernel.fileSystem.read(pcb.path)
        log.logger.debug(pcbACargar.instructions)
        frameSize = self.kernel.hardware.mmu.frameSize
        progSize = len(pcbACargar.instructions)
        paginas = (progSize + frameSize - 1) // frameSize
        pageTable = dict()
        #  no tiene que cargar ninguna pagina y lanza un pageFault
        for pag in range(paginas):
            pageTable[pag] = None
        # Retornamos la tabla de páginas "virtual"
        return pageTable

## DISPATCHER
class Dispatcher():

    def __init__(self,kernel):
        self._kernel = kernel
    
    @property
    def kernel(self):
        return self._kernel

    def load(self, pcb):
        self.kernel.hardware.cpu.pc = pcb.pc
        self.kernel.hardware.cpu._ir = None  # solo en api/: si no, el IR muestra la última instrucción del proceso anterior
        self.kernel.hardware.mmu.resetTLB()
        for page, value in pcb.pageTable.items():
            if value is not None:
                frame = value[0]       
                self.kernel.hardware.mmu.setPageFrame(page,frame) 
            else:
                self.kernel.hardware.mmu.setPageFrame(page,None)
        self.kernel.runningPCB = pcb
        self.kernel.hardware.timer.reset() 
   
    def save(self, pcb):
        pcb.pc = self.kernel.hardware.cpu.pc 
        self.kernel.runningPCB = None
        self.kernel.hardware.cpu.pc = -1


## PCB
class PCB:
    def __init__(self, pid, processName, prioridad = None):
        self._pid = pid  # lo asigna el kernel: cada simulación cuenta sus propios pid
        self._pc = 0
        self._state = "Ready"
        self._path = processName
        self._priority = prioridad if prioridad is not None else 5  # sin prioridad = la más baja, evita comparar con None
        self._priorityTemp = self._priority
        self._pageTable = dict()

    @property
    def pid(self):
        return self._pid
    
    @property
    def pc(self):
        return self._pc

    @property
    def priority(self):
        return self._priority

    @pc.setter
    def pc(self, value):
        self._pc = value

    @property
    def state(self):
        return self._state 

    @state.setter
    def state(self,newState):
        self._state = newState

    @property
    def priorityTemp(self):
        return self._priorityTemp

    @priorityTemp.setter
    def priorityTemp(self,newPrioTemp):
        self._priorityTemp = newPrioTemp

    @property
    def pageTable(self):
        return self._pageTable

    @property
    def path(self):
        return self._path

    def setPageTable(self,table):
        self._pageTable = table
        
        
    def __repr__(self):
        return "pid: {pid} pc: {pc} estado: {estado} nombreProceso: {nombre} prioridad: {prioridad} prioridadTemporal: {prioTemp} pageTable: {pageTable}\n ".format(pid=self._pid, pc=self._pc,estado=self._state, nombre=self._path, prioridad = self._priority, prioTemp = self._priorityTemp, pageTable = self._pageTable)
       

#PCBTable
class PCBTable:

    def __init__(self):
        self._table = {}

    def add(self,pcb):
        self._table[pcb.pid] = pcb
    
    def get(self,pid):
        return self._table.get(pid)
    
    def remove(self, pid):
        if pid in self._table:
            return self._table.pop(pid)
        return None

class AbstractScheduler:
    name = 'Abstract'

    def __init__(self):
        self.readyQueue = []

    def add(self, pcb): ##agrega un pcb a la readyQueue
        self.readyQueue.append(pcb)

    def isEmpty(self): ## retorna si la readyqueue esta vacia o no
        return len(self.readyQueue) == 0

    def getNextPcb(self): # None si la readyQueue esta vacia, sino el primero
        if self.isEmpty():
            return None
        return self.readyQueue.pop(0)

    def checkTick(self):
        pass

    def mustExpropiate(self, PCBenPC, PCBParaAgregar):
        return False


class schedulerFCFS(AbstractScheduler):
    name = 'FCFS'


class schedulerRR(AbstractScheduler):
    name = 'RR'

    def __init__(self, quantum):
        super().__init__()
        self._quantum = quantum  # el kernel lo pasa al timer de su hardware

    @property
    def quantum(self):
        return self._quantum


class schedulerPrioridad(AbstractScheduler):
    TICKS_AGING = 5 #cada cuantos ticks se realiza el aging

    def __init__(self, expropiativo=False):
        super().__init__()
        self._expropiativo = expropiativo
        self._tickParaAging = self.TICKS_AGING
        self.name = 'PrEx' if expropiativo else 'PrNEx'

    def getNextPcb(self): # devuelve el pcb con mayor prioridad (0 es la mas alta)
        if self.isEmpty():
            return None
        pcbConMasPrioridad = min(self.readyQueue, key=lambda pcb: pcb.priorityTemp)
        self.readyQueue.remove(pcbConMasPrioridad)
        return pcbConMasPrioridad

    def checkTick(self):
        if self._tickParaAging == 0:
            self._tickParaAging = self.TICKS_AGING
            for pcb in self.readyQueue:
                if pcb.priorityTemp > 0:
                    pcb.priorityTemp -= 1
            log.logger.info(f"Se realizo aging, prioridades: {self.readyQueue}")
        else:
            self._tickParaAging -= 1

    def mustExpropiate(self, PCBenPC, PCBParaAgregar):
        return self._expropiativo and PCBParaAgregar.priorityTemp < PCBenPC.priorityTemp



class schedulerSJF(AbstractScheduler):
    # no expropiativo: elige el proceso con la próxima ráfaga de CPU más corta (empate: el que llegó primero)
    name = 'SJF'

    def getNextPcb(self):
        if self.isEmpty():
            return None
        pcbMasCorto = min(self.readyQueue, key=self.proximaRafaga)
        self.readyQueue.remove(pcbMasCorto)
        return pcbMasCorto

    def proximaRafaga(self, pcb):
        instrucciones = self.kernel.fileSystem.read(pcb.path).instructions[pcb.pc:]
        rafaga = 0
        for instruccion in instrucciones:
            rafaga += 1  # el IO o el EXIT que cierra la ráfaga también ocupa un tick de CPU
            if instruccion != INSTRUCTION_CPU:
                break
        return rafaga


###  Algoritmo de seleccion de victima
class FifoVictimSelector:

    def __init__(self):
        self._queue = []  

    def addFrame(self, frame):
        if frame not in self._queue:
            self._queue.append(frame)

    def removeFrame(self, frame):
        if frame in self._queue:
            self._queue.remove(frame)

    def selectVictim(self):
        if len(self._queue) == 0:
            return None
        victim = self._queue[0]
        self._queue = self._queue[1:]
        return victim


class LruVictimSelector(FifoVictimSelector):
    # víctima: el frame usado hace más tiempo, según lo que anota la MMU en cada acceso

    def __init__(self, mmu):
        super().__init__()
        self._mmu = mmu

    def selectVictim(self):
        if len(self._queue) == 0:
            return None
        victim = min(self._queue, key=lambda frame: self._mmu.ultimoUso.get(frame, 0))
        self._queue.remove(victim)
        return victim


class SegundaOportunidadVictimSelector(LruVictimSelector):
    # FIFO, pero si el frame tiene el bit de referencia en 1 se lo baja a 0 y pasa al final de la cola

    def selectVictim(self):
        while self._queue:
            frame = self._queue.pop(0)
            if frame not in self._mmu.referenciado:
                return frame
            self._mmu.referenciado.discard(frame)
            self._queue.append(frame)
        return None




# emulates the core of an Operative System
class Kernel():

    def __init__(self, hardware, scheduler=None, frameSize=4, victimSelector=None):
        self._hardware = hardware  # cada kernel maneja su propio hardware: no hay global
        self._pidCount = 0
        ## setup interruption handlers
        killHandler = KillInterruptionHandler(self)
        hardware.interruptVector.register(KILL_INTERRUPTION_TYPE, killHandler)

        ioInHandler = IoInInterruptionHandler(self)
        hardware.interruptVector.register(IO_IN_INTERRUPTION_TYPE, ioInHandler)

        ioOutHandler = IoOutInterruptionHandler(self)
        hardware.interruptVector.register(IO_OUT_INTERRUPTION_TYPE, ioOutHandler)

        newHandler = NewIterruptionHandler(self)
        hardware.interruptVector.register(NEW_INTERRUPTION_TYPE, newHandler)

        timeoutHandler = TimeoutInterruptionHandler(self)
        hardware.interruptVector.register(TIMEOUT_INTERRUPTION_TYPE, timeoutHandler)

        statHandler =  StatInterruptionHandler(self)
        hardware.interruptVector.register(STAT_INTERRUPTION_TYPE, statHandler)
        
        pageFaultHandler = PageFaultInterruptionHandler(self)
        hardware.interruptVector.register(PAGE_FAULT_INTERRUPTION_TYPE, pageFaultHandler)
        ## controls the Hardware's I/O Device
        self._ioDeviceController = IoDeviceController(hardware.ioDevice)
        self._loader = Loader(self)
        self._pcbTable = PCBTable()
        self._scheduler = scheduler or schedulerFCFS()
        self._scheduler.kernel = self  # SJF necesita leer los programas del file system
        if isinstance(self._scheduler, schedulerRR):
            hardware.timer.quantum = self._scheduler.quantum
        self._runningPCB = None
        self._dispatcher = Dispatcher(self)
        self._diagrama = DiagramGant(self)
        self._fileSystem = FileSystem()
        self._memoryManager = MemoryManager(frameSize, self, victimSelector or FifoVictimSelector())
        hardware.cpu.enable_stats = True
        ##para ver totalidad de frames
        log.logger.debug(self._memoryManager.framesLibres)
        self.pageFaultCount = 0 # para saber cuantos fallos hubo
    @property
    def hardware(self):
        return self._hardware

    def nuevoPid(self):
        self._pidCount += 1
        return self._pidCount

    @property
    def ioDeviceController(self):
        return self._ioDeviceController

    @property
    def runningPCB(self):
        return self._runningPCB

    @property
    def loader(self):
        return self._loader

    @property
    def pcbTable(self):
        return self._pcbTable

    @property
    def scheduler(self):
        return self._scheduler

    @property
    def dispatcher(self):
        return self._dispatcher

    @property
    def diagrama(self):
        return self._diagrama
    
    @property
    def fileSystem(self):
        return self._fileSystem
    
    @property
    def memoryManager(self):
        return self._memoryManager
    
    
    @runningPCB.setter
    def runningPCB(self,pcb):
        self._runningPCB = pcb

    ## emulates a "system call" for programs execution
    def run(self, path,priority = None):
        newIRQ = IRQ(NEW_INTERRUPTION_TYPE, [path, priority])
        self.hardware.interruptVector.handle(newIRQ)

    def cargarPcb(self,pcb):
        if self.runningPCB is None:
            pcb.state = "Running"
            self.dispatcher.load(pcb)
        elif self.scheduler.mustExpropiate(self.runningPCB,pcb):
            pcbExpropiado = self.runningPCB
            self.dispatcher.save(pcbExpropiado)  # guarda su pc para que retome donde estaba
            pcbExpropiado.state = "Ready"
            self.scheduler.add(pcbExpropiado)
            pcb.state = "Running"
            self.dispatcher.load(pcb)
        else:
            pcb.state = "Ready"
            self.scheduler.add(pcb)

    def __repr__(self):
        return "Kernel"
