/// <reference types="vite/client" />

declare module 'pdfmake/build/pdfmake' {
  const pdfMake: {
    addVirtualFileSystem?: (vfs: Record<string, string>) => void;
    vfs?: Record<string, string>;
    createPdf: (documentDefinitions: unknown) => {
      download: (filename?: string) => void;
    };
  };
  export default pdfMake;
}

declare module 'pdfmake/build/vfs_fonts' {
  const vfs: Record<string, string>;
  export default vfs;
}
