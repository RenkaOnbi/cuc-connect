// Binary assets imported as ArrayBuffer via the wrangler "Data" module rule.
declare module '*.xlsx' {
  const data: ArrayBuffer;
  export default data;
}

declare module '*.docx' {
  const data: ArrayBuffer;
  export default data;
}
