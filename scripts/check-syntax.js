const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const start = html.lastIndexOf("<script>");
const end = html.lastIndexOf("</script>");
if (start < 0 || end <= start) {
  console.error("inline script not found");
  process.exit(1);
}
const sources = {
  "index.html inline": html.slice(start + 8, end),
};
for (const name of fs.readdirSync(path.join(root, "src"))) {
  if (name.endsWith(".js"))
    sources["src/" + name] = fs.readFileSync(
      path.join(root, "src", name),
      "utf8",
    );
}
for (const [name, source] of Object.entries(sources)) {
  try {
    new Function(source);
  } catch (error) {
    console.error(name + ": " + error.message);
    process.exit(1);
  }
}
console.log("syntax: ok");
