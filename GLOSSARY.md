# LadderLab

A web platform for learning industrial automation (PLCs, HMIs, field wiring) by building and running simulated hardware setups in the browser, without owning real equipment.

## Language

### Building a setup

**Component**:
A simulated piece of hardware placed in a **Workspace**, such as a controller, an HMI panel, a power supply, a push button or a lamp.
_Avoid_: Device, part, element, hardware

**Component Model**:
The catalog entry a **Component** is created from, describing its **Ports** and behavior (e.g. "M221-style controller").
_Avoid_: Device model, template, component type

**Port**:
A connection point on a **Component**, such as a digital input terminal or an Ethernet socket.
_Avoid_: Pin, terminal, socket, connector

**Wire**:
A connection between two **Ports**, either electrical I/O or a network link.
_Avoid_: Cable, link, edge, connection

**Workspace**:
One learner's saveable canvas of **Components** and the **Wires** between them.
_Avoid_: Project, board, canvas, scene

### Learning

**Lesson**:
A guided, step-by-step tutorial that may start from a prepared **Workspace**.
_Avoid_: Tutorial, course, exercise
