<div align="center">

# Week 2: AI Inside Real MERN Applications

**React + Express + MongoDB apps where the model suggests and the application enforces.**

[← All weeks](../README.md) · [Problem statements](https://github.com/mrinal1224/L-D-AI-Engineering-2028-A/tree/main/assignments/week-2)

</div>

---

## Assignments

| # | Assignment | Difficulty | Concept | Main endpoints |
| :-: | --- | :-: | --- | --- |
| 01 | [**Personalized Study Plan Generator**](01-personalized-study-plan/) | Medium | Dynamic prompts, preview → confirm, MongoDB persistence | `POST /api/plans/preview` · `POST /api/plans/confirm` |
| 02 | AI Interview Preparation Workspace | Medium | Multiple AI services, saved context and feedback | `POST /api/practice/generate` · `POST /api/practice/review` |
| 03 | AI Project Submission Review Dashboard | Medium–Hard | Rubric-grounded generation and human approval | `POST /api/submissions/:id/reviews` · `PATCH /api/reviews/:id/approve` |

## How the week builds up

```mermaid
flowchart LR
    A["01 Study plan<br/>preview → confirm"] --> B["02 Interview prep<br/>two AI services, saved history"] --> C["03 Project reviewer<br/>draft → instructor approval"]
```

## Highlights

<table>
<tr>
<td valign="top">

### 01 · Personalized Study Plan Generator

Extends the course's StudyPilot app. A student previews a day-wise AI plan for a saved goal and saves it only when happy with it.

- Days and hours are counted in code from the goal stored in MongoDB, never from the browser
- Preview and Regenerate write nothing; Save stores the approved draft without another model call
- Editing the goal after a preview makes Save return `409`; a fresh preview is required
- Plans show as a planner sheet with a checkbox per day, saved to MongoDB
- **Bonus:** the same preview can't be saved twice (unique `previewId`, `409` on repeat) · [🎬 demo video](01-personalized-study-plan/media/demo.mp4)

[Read more →](01-personalized-study-plan/)

</td>
</tr>
</table>

## Shared rules for the week

> [!NOTE]
> - JavaScript, React, Express, Mongoose, MongoDB and the LangChain Gemini integration.
> - Check IDs, records, dates and state before calling the model; save AI output only after it is valid.
> - Status codes: `400` bad input, `404` missing record, `409` stale or repeated action, `502` model failure, `500` database error.
> - Synthetic data only; secrets stay in `.env`.
