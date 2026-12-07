import { config } from "./config.js";
import { llm } from "./llm.js";
import { createApp } from "./app.js";

const app = createApp({
  invokeModel: (messages) => llm.invoke(messages),
});

app.listen(config.port, () => {
  console.log(`Interview evaluator listening on http://localhost:${config.port}`);
  console.log(`Using model: ${config.model}`);
});
