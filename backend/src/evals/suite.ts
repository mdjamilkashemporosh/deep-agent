export const cases = [
  {
    competitors: ["Notion", "Coda"],
    focus: "Compare pricing and collaboration",
    terms: ["pricing", "collaboration"],
    sample: `## Executive summary
Notion emphasizes flexible workspaces. Coda combines documents and workflows.
Both support collaboration.

| Dimension | Notion | Coda |
| --- | --- | --- |
| Pricing | Per seat | Per maker |
| Confidence | Medium | Medium |

## Recommended next steps
Compare costs for a team of ten.`,
  },
  {
    competitors: ["Slack", "Microsoft Teams"],
    focus: "Compare integrations in a concise brief of at most 150 words",
    terms: ["integrations"],
    limit: 150,
    sample: `## Executive summary
Slack and Microsoft Teams both offer integrations.

| Product | Integrations |
| --- | --- |
| Slack | Third-party apps |
| Microsoft Teams | Microsoft 365 |

## Next steps
Pilot both with the same workflow.`,
  },
  {
    competitors: ["Asana", "Trello", "Jira"],
    focus: "Compare automation and reporting across all three project management tools",
    terms: ["automation", "reporting"],
    sample: `## Executive summary
Asana and Trello suit different planning styles. Jira adds workflows for software teams.

| Tool | Automation | Reporting |
| --- | --- | --- |
| Asana | Task rules | Portfolio views |
| Trello | Board rules | Dashboard |
| Jira | Issue rules | Sprint reports |

## Next steps
Recreate one sprint in each tool and compare setup time.`,
  },
  {
    competitors: ["Shopify", "WooCommerce"],
    focus: "Compare hosting and maintenance for a small shop in at most 60 words",
    terms: ["hosting", "maintenance"],
    limit: 60,
    sample: `## Executive summary
Shopify bundles hosting. WooCommerce gives shop owners more control over maintenance.

| Platform | Hosting |
| --- | --- |
| Shopify | Included |
| WooCommerce | Merchant chooses provider |

## Next steps
Estimate monthly upkeep before choosing a platform.`,
  },
  {
    competitors: ["GitHub", "GitLab"],
    focus: "Compare self-hosting and migration. Include strengths and weaknesses.",
    terms: ["self-hosting", "migration", "strengths", "weaknesses"],
    sample: `## Executive summary
Compare self-hosting options before planning a migration.

| Platform | Strengths | Weaknesses |
| --- | --- | --- |
| GitHub | Familiar pull requests | Enterprise setup overhead |
| GitLab | Integrated pipelines | Runner maintenance |

## Next steps
Migrate a test repository and check permissions, issue history and pipelines.`,
  },
  {
    competitors: ["Stripe", "Adyen"],
    focus: "Compare fees and regional availability. State confidence and flag unknowns.",
    terms: ["fees", "regional availability", "confidence", "unknowns"],
    sample: `## Executive summary
Regional availability and fees depend on the merchant's location and payment mix.

| Provider | Unknowns | Confidence |
| --- | --- | --- |
| Stripe | Volume discounts | Low |
| Adyen | Contract terms | Low |

## Next steps
Request quotes for the same countries and transaction volumes.`,
  },
];

export function score(test: typeof cases[number], report: string) {
  const lower = report.toLowerCase();
  const words = report.match(/\S+/g)?.length ?? 0;
  return [
    ...test.competitors.map(name => ({
      label: "Mentions " + name, passed: lower.includes(name.toLowerCase()),
    })),
    ...test.terms.map(term => ({
      label: "Mentions " + term, passed: lower.includes(term),
    })),
    { label: "Executive summary", passed: /executive summary/i.test(report) },
    { label: "Markdown comparison table", passed: /^ *\|?.+\|.+\n *\|? *:?-{3,}:? *\| *:?-{3,}:?.*\n.*\|/m.test(report) },
    { label: "Next steps", passed: /next steps|recommendations/i.test(report) },
    ...(test.limit ? [{ label: words + " / " + test.limit + " words", passed: words <= test.limit }] : []),
  ];
}
