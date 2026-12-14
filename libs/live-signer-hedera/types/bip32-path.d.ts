declare module "bip32-path" {
  export type BIPPath = {
    toPathArray: () => number[];
  };

  export function fromString(path: string): BIPPath;
}
