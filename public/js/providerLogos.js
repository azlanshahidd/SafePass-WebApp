// Simplified, brand-accurate icon marks for each supported storage provider —
// used anywhere the UI shows which service a file, connection, or filter
// belongs to. Shared as a global so every page script can reuse the same set.
const PROVIDER_LOGOS = {
  google: `
    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M8.1 2.5H15.9L23.4 15.4L19.5 22.2L8.1 2.5Z" fill="#FFCA28"/>
      <path d="M8.1 2.5L0.6 15.4L4.5 22.2L15.9 2.5H8.1Z" fill="#26A69A"/>
      <path d="M23.4 15.4H8.4L4.5 22.2H19.5L23.4 15.4Z" fill="#4285F4"/>
    </svg>`,
  dropbox: `
    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M6 3L12 7L6 11L0 7L6 3Z" fill="#0061FF"/>
      <path d="M18 3L24 7L18 11L12 7L18 3Z" fill="#0061FF"/>
      <path d="M0 15L6 11L12 15L6 19L0 15Z" fill="#0061FF"/>
      <path d="M12 15L18 11L24 15L18 19L12 15Z" fill="#0061FF"/>
      <path d="M6 20.4L12 16.4L18 20.4L12 24L6 20.4Z" fill="#0061FF"/>
    </svg>`,
  pcloud: `
    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M17.5 9.2C17 6.3 14.5 4 11.4 4C9 4 6.9 5.4 5.9 7.5C3.4 7.8 1.5 9.9 1.5 12.5C1.5 15.3 3.8 17.6 6.6 17.6H17.2C19.6 17.6 21.5 15.7 21.5 13.3C21.5 11.1 19.9 9.3 17.8 9.1C17.7 9.1 17.6 9.1 17.5 9.2Z" fill="#17BAF1"/>
      <path d="M10.2 11.3L12.6 13.7L16.8 9.5" stroke="white" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
};

const PROVIDER_LABELS = { google: 'Google Drive', dropbox: 'Dropbox', pcloud: 'pCloud' };
