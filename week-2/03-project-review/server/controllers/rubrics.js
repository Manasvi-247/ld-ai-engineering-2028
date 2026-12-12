import Rubric from "../models/Rubric.js";
import Submission from "../models/Submission.js";
import { parseRubricBody } from "../services/validation.js";
import { criteriaCount } from "../services/logger.js";

export const RUBRIC_NOT_FOUND = "Rubric not found.";

export function createRubricsController({ logger }) {
  async function create(req, res) {
    const parsed = parseRubricBody(req.body);
    if (parsed.error) {
      logger.info("rubric", `create → 400 ${parsed.error}`);
      return res.status(400).json({ error: parsed.error });
    }
    const rubric = await Rubric.create(parsed.value);
    logger.info("rubric", `create → 201 rubric=${rubric.id} ("${rubric.title}", ${criteriaCount(rubric.criteria.length)})`);
    return res.status(201).json(rubric);
  }

  async function list(req, res) {
    const [rubrics, counts] = await Promise.all([
      Rubric.find().sort({ createdAt: -1, _id: -1 }).lean(),
      Submission.aggregate([{ $group: { _id: "$rubric", count: { $sum: 1 } } }]),
    ]);
    const byRubric = new Map(counts.map((row) => [String(row._id), row.count]));
    res.json(rubrics.map((r) => ({ ...r, submissionCount: byRubric.get(String(r._id)) ?? 0 })));
  }

  async function get(req, res) {
    const rubric = await Rubric.findById(req.params.id).lean();
    if (!rubric) return res.status(404).json({ error: RUBRIC_NOT_FOUND });
    const submissionCount = await Submission.countDocuments({ rubric: rubric._id });
    return res.json({ ...rubric, submissionCount });
  }

  return { create, list, get };
}
