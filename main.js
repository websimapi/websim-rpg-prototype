// This file is the entry point for your project.
// You can import other files and modules from here.

console.log("Hello from main.js!");

// The error message indicates an issue with resolving the 'websim' module specifier.
// To fix this, we'll import directly from the CDN URL instead of using an import map.
try {
    const websim = await import('https://unpkg.com/websim@0.1.0/dist/websim.js');
    console.log("Successfully imported 'websim'", websim);
} catch (e) {
    console.error("Failed to import 'websim'.", e);
}