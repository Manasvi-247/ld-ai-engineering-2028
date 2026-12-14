// Synthetic conversations for the demo and the tests: no real people, no real data.
// Each turn is a user prompt and a short tutor reply, stored exactly as a live turn would be.
export const SEED_CONVERSATIONS = Object.freeze([
  {
    id: "seed-python-basics",
    turns: [
      [
        "I'm a beginner. My preferred language is Python.",
        "Welcome! Python is a great first language. Ask me anything, and I'll keep the examples in Python.",
      ],
      [
        "How do I loop over a list?",
        "Use a `for` loop:\n\n```python\nfruits = [\"apple\", \"pear\"]\nfor fruit in fruits:\n    print(fruit)\n```",
      ],
    ],
  },
  {
    id: "seed-js-closures",
    turns: [
      [
        "Explain closures in JavaScript with a small example.",
        "A closure is a function that keeps access to variables from where it was created:\n\n```javascript\nfunction makeCounter() {\n  let count = 0;\n  return () => ++count;\n}\n```",
      ],
    ],
  },
]);
