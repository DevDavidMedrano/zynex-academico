import pkg from "../../../package.json" with { type: "json" };

/** Versión de la API, tomada de su package.json (funciona igual con tsx y con el build de tsup). */
export const APP_VERSION: string = pkg.version;
