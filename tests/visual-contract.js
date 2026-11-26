import { parse } from "@babel/parser";
import traverse from "@babel/traverse";

// Source-level guard for the recovered CSS/Motion contract; not a screenshot test.
export function visualContract(source) {
  const values = [];
  const ast = parse(source, { sourceType: "module", plugins: ["jsx"] });
  function literals(node) {
    if (!node || typeof node !== "object") return [];
    if (
      ["StringLiteral", "NumericLiteral", "BooleanLiteral"].includes(node.type)
    )
      return [[node.type, node.value]];
    if (node.type === "TemplateElement")
      return [["template", node.value.cooked]];
    return Object.entries(node)
      .filter(
        ([key]) => !["loc", "start", "end", "extra", "comments"].includes(key),
      )
      .flatMap(([, value]) =>
        Array.isArray(value) ? value.flatMap(literals) : literals(value),
      );
  }
  function collect(name, value) {
    if (
      [
        "className",
        "layoutId",
        "key",
        "initial",
        "animate",
        "exit",
        "transition",
        "style",
      ].includes(name)
    )
      values.push(JSON.stringify([name, literals(value)]));
  }
  traverse(ast, {
    JSXAttribute(p) {
      collect(p.node.name.name, p.node.value);
    },
    JSXSpreadAttribute(p) {
      if (p.node.argument.type === "ObjectExpression")
        for (const prop of p.node.argument.properties)
          collect(prop.key?.name ?? prop.key?.value, prop.value);
    },
  });
  return values.sort();
}
