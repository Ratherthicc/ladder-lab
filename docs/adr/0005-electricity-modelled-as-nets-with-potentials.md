# Electricity is modelled as Nets with potentials, not as signals or circuit physics

`sim-engine` treats wiring the way an electrician reads it. **Ports** joined by **Wires**, or joined inside a **Component** (such as a pressed push button), form a **Net**, and each **Net** resolves to +24V, 0V, floating or short. A **Component** reads the potential of the **Nets** on its **Ports** and drives potentials onto them. We chose this so the **Learner** wires real circuits, with a supply, a load and a 0V return, instead of connecting abstract outputs to inputs.

## Considered Options

- **Directional boolean signals from outputs to inputs**: simpler to evaluate, but can't express wiring like "the push button passes 24V through to the **Controller** input", where a **Component** has no output of its own.
- **Real circuit simulation (voltages, currents, resistance)**: accurate, but far too complex for the value it adds to learning wiring and ladder logic.

## Consequences

- Wiring mistakes such as a short or a missing 0V return appear from the model itself, without special-casing each one.
- Every change to **Wires** or to a **Component**'s internal connections means resolving the affected **Nets** again before **Components** read them.
- Effects that need currents or analog values (overload by current, voltage drop, analog I/O) can't be expressed. They would need a new decision.
