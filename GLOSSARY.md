# LadderLab

A web platform for learning industrial automation (PLCs, HMIs, field wiring) by building and running simulated hardware setups in the browser, without owning real equipment.

## Language

### People

**Account**:
A person's sign-in identity in LadderLab, which acts as a **Learner**, an **Author** or an **Admin**.
_Avoid_: User, profile, member

**Learner**:
A person who builds **Workspaces** and works through **Lessons**.
_Avoid_: Student, user, trainee

**Author**:
A person who creates and edits **Lessons**.
_Avoid_: Instructor, teacher, creator, editor

**Guest**:
A person using LadderLab without an **Account**, who can build and run one **Workspace** that stays on their own device.
_Avoid_: Anonymous user, visitor, trial user

**Admin**:
A person who manages **Accounts** and decides who is an **Author**.
_Avoid_: Moderator, superuser, staff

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
One **Learner**'s or **Guest**'s saveable canvas of **Components** and the **Wires** between them.
_Avoid_: Project, board, canvas, scene

### Running a setup

**Simulation**:
One running instance of a **Workspace**, holding everything that changes while it runs.
_Avoid_: Session, run, instance, runtime

**Fault**:
A state in which a **Component** stops working because of a wiring mistake, such as a power supply cutting its output on a short, until the mistake is removed.
_Avoid_: Error, failure, trip, alarm

**Controller**:
A **Component** that runs a **Program**, the simulated equivalent of a PLC.
_Avoid_: PLC (in product text), CPU, logic module

**Program**:
The ladder logic a **Controller** runs, made of **Rungs**.
_Avoid_: Code, script, ladder (as a noun), logic

**Rung**:
One line of a **Program** that sets an output from a combination of conditions.
_Avoid_: Line, row, network, statement

**Scan**:
One pass of a **Controller**: read all inputs, run every **Rung** once, then write all outputs.
_Avoid_: Cycle, tick, loop, iteration

**Contact**:
A condition in a **Rung** that reads one **Address**, either true when it is on (normally open) or when it is off (normally closed).
_Avoid_: Switch, input, condition

**Coil**:
The end of a **Rung** that writes the **Rung**'s result to one **Address**.
_Avoid_: Output, assignment, actuator

**Address**:
A named location in a **Controller**'s memory, such as `%I0.0` for an input **Port**, `%Q0.0` for an output **Port** or `%M0` for an internal bit.
_Avoid_: Variable, register, tag, pin

**Timer**:
A **Controller** block that switches its output a preset time after its input changes: on-delay turns on once the input has stayed on that long, off-delay stays on that long after the input turns off.
_Avoid_: Delay, clock, countdown

**Counter**:
A **Controller** block that counts each time its count input turns on, turns its output on once the count reaches a preset, and goes back to zero while its reset input is on.
_Avoid_: Tally, accumulator, totalizer

**Download**:
Replacing the **Program** a **Controller** runs with the **Learner**'s edited version, which resets the **Controller**'s memory.
_Avoid_: Deploy, upload, flash, apply

**Net**:
A set of **Ports** joined by **Wires** or inside a **Component** (such as a pressed push button), which together sit at +24V, 0V, nothing (floating) or both (short).
_Avoid_: Node, circuit, signal, line

### Learning

**Lesson**:
A guided, step-by-step tutorial that may start from a prepared **Workspace**.
_Avoid_: Tutorial, course, exercise
