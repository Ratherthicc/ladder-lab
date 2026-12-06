/** Network Ports exist only so a Wire between the two kinds can be rejected. */
export type PortKind = "electrical" | "network";

export type ComponentModelId = "power-supply-24v" | "lamp";

/** What an electrical Port forces onto its Net, if anything. */
export type PortDrive = "+24V" | "0V";

export interface PortDefinition {
  name: string;
  kind: PortKind;
  drives?: PortDrive;
}

export interface ComponentModel {
  id: ComponentModelId;
  ports: readonly PortDefinition[];
}

export const componentModels: Record<ComponentModelId, ComponentModel> = {
  "power-supply-24v": {
    id: "power-supply-24v",
    ports: [
      { name: "+24V", kind: "electrical", drives: "+24V" },
      { name: "0V", kind: "electrical", drives: "0V" },
    ],
  },
  lamp: {
    id: "lamp",
    ports: [
      { name: "X1", kind: "electrical" },
      { name: "X2", kind: "electrical" },
    ],
  },
};

export function isComponentModelId(model: string): model is ComponentModelId {
  return Object.hasOwn(componentModels, model);
}
