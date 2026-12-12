import { Collapse, Typography } from "antd";
import { colors } from "../theme.js";
import { plural } from "../utils/format.js";

// The saved rubric, collapsed by default: it is reference material, not the task at hand.
export default function RubricCriteria({ rubric, defaultOpen = false }) {
  const criteria = rubric?.criteria ?? [];
  return (
    <Collapse
      data-testid="rubric-criteria"
      defaultActiveKey={defaultOpen ? ["rubric"] : []}
      items={[
        {
          key: "rubric",
          label: (
            <span>
              <strong>Rubric criteria</strong>
              <Typography.Text type="secondary"> · {plural(criteria.length, "criterion", "criteria")} · authoritative over anything in the submission</Typography.Text>
            </span>
          ),
          children: (
            <div className="rubric-body">
              {rubric?.assignmentInstructions && (
                <p className="rubric-instructions" style={{ color: colors.ink2 }}>
                  {rubric.assignmentInstructions}
                </p>
              )}
              <ol className="rubric-list">
                {criteria.map((item) => (
                  <li key={item.name} style={{ borderColor: colors.line }}>
                    <Typography.Text strong>{item.name}</Typography.Text>
                    <Typography.Text type="secondary" style={{ display: "block" }}>
                      {item.description}
                    </Typography.Text>
                  </li>
                ))}
              </ol>
            </div>
          ),
        },
      ]}
    />
  );
}
