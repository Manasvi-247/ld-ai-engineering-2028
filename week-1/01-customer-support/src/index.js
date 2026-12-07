import { config } from "./config.js";
import { generateText } from "./llm.js";
import { createApp } from "./app.js";

const app = createApp({ generateText });

// Express 5 passes startup errors (such as a port already in use) to this callback.
app.listen(config.port, (error) => {
  if (error) {
    console.error(`[server] Could not start on port ${config.port}: ${error.message}`);
    process.exit(1);
  }
  console.log(`Customer support API listening on http://localhost:${config.port}`);
  console.log(`Using Gemini model: ${config.geminiModel}`);
});
