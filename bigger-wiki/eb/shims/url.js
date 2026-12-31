// block: Engine in the page
// node:url for the page: paths are already URLs here

// turn a path into a full address in the page
export const pathToFileURL = (p) => new URL(p, location.href)
export default { pathToFileURL }
