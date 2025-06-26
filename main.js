// This file is the entry point for your project.
// You can import other files and modules from here.

console.log("Hello from main.js!");

// The error message indicates an issue with importing 'websim'.
// The import map in index.html should fix this.
// Let's add an example import to confirm.
try {
    const websim = await import('websim');
    console.log("Successfully imported 'websim'", websim);
} catch (e) {
    console.error("Failed to import 'websim'. Please ensure the import map in index.html is correct.", e);
}

