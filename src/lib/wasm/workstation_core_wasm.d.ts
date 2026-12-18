/* tslint:disable */
/* eslint-disable */

export function appId(): string;

export function appVersion(): string;

export function buildWorkstationStack(input: any): any;

export function defaultDisplayScale(): number;

export function defaultMemoryLimit(): string;

export function endpointName(): string;

export function makeHostname(): string;

export function makeSingBoxConfig(outbound_server: string, outbound_port: number, allow_host_docker_internal: boolean): string;

export function makeStackId(taken: any): string;

export function pickHostPort(stack_id: string, occupied: any): number;

export function validateBuildProxy(value: string): string | undefined;

/**
 * The JS caller passes a number. Reproduce the old validation for values a
 * `u16` cannot represent instead of silently truncating them.
 */
export function validatePort(port: number): string | undefined;

export function validateSocksHost(host: string): string | undefined;

export function validateWorkstationName(name: string): string | undefined;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly appId: () => [number, number];
    readonly appVersion: () => [number, number];
    readonly buildWorkstationStack: (a: any) => [number, number, number];
    readonly defaultDisplayScale: () => number;
    readonly defaultMemoryLimit: () => [number, number];
    readonly endpointName: () => [number, number];
    readonly makeHostname: () => [number, number, number, number];
    readonly makeSingBoxConfig: (a: number, b: number, c: number, d: number) => [number, number];
    readonly makeStackId: (a: any) => [number, number, number, number];
    readonly pickHostPort: (a: number, b: number, c: any) => [number, number, number];
    readonly validateBuildProxy: (a: number, b: number) => [number, number];
    readonly validatePort: (a: number) => [number, number];
    readonly validateSocksHost: (a: number, b: number) => [number, number];
    readonly validateWorkstationName: (a: number, b: number) => [number, number];
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
