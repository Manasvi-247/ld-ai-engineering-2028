/**
 * Calls the get_university_information tool directly, without the agent or
 * any API key (assignment step 4): a valid topic, an alias, an unknown topic
 * and an invalid argument type that zod rejects.
 *
 * Usage: npm run try:tool
 */
import { createUniversityInfoTool } from "../src/tools/universityInfoTool.js";

const universityTool = createUniversityInfoTool();

const cases = [
  ["valid topic", { topic: "library" }],
  ["alias, mixed case and spaces", { topic: "  End-Term EXAMS " }],
  ["unknown topic", { topic: "hostel wifi" }],
  ["invalid argument type", { topic: 42 }],
];

for (const [label, input] of cases) {
  console.log(`\n# ${label}: invoke(${JSON.stringify(input)})`);
  try {
    console.log(await universityTool.invoke(input));
  } catch (error) {
    console.log(`rejected by the zod schema: ${error.message.split("\n")[0]}`);
  }
}
