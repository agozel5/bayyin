// Boutons Bayyin pour le Centre de contrôle, l'écran verrouillé et le bouton Action (iOS 18+).
// expo-widgets ne sait pas encore créer ces « contrôles » : on les ajoute dans le fichier index.swift
// qu'il génère pour son extension (ExpoWidgetsTarget), une fois ce fichier écrit.
// Ce plugin doit être placé AVANT "expo-widgets" dans app.json : les modifications « dangerous »
// s'exécutent dans l'ordre inverse, il passe donc juste après la génération des fichiers.
// Les « intents » des boutons sont AUSSI compilés dans l'app : iOS exécute OpenURLIntent dans le
// processus de l'app ; s'ils n'existent que dans l'extension, toucher le bouton ne fait rien.
const fs = require("fs");
const path = require("path");
const { withDangerousMod, withXcodeProject, IOSConfig } = require("expo/config-plugins");

const CONTROLS = [
  { name: "BayyinScanControl", kind: "scan", url: "bayyin://scan", icon: "barcode.viewfinder",
    fr: ["Scanner un produit", "Ouvre directement le scanner de Bayyin"], en: ["Scan a product", "Opens the Bayyin scanner"] },
  { name: "BayyinPhotoControl", kind: "photo", url: "bayyin://photo", icon: "text.viewfinder",
    fr: ["Photo des ingrédients", "Photographiez une liste d'ingrédients"], en: ["Ingredients photo", "Take a photo of an ingredient list"] },
  { name: "BayyinPlacesControl", kind: "places", url: "bayyin://places", icon: "mappin.and.ellipse",
    fr: ["Commerces halal", "Les commerces halal autour de vous"], en: ["Halal shops", "Halal shops around you"] },
];

const MARK = "// Bayyin — contrôles iOS 18";

const q = JSON.stringify;
const INTENTS_FILE = "BayyinControlIntents.swift";

function intents() {
  return CONTROLS.map((c) => `
@available(iOS 18.0, *)
struct ${c.name}Intent: AppIntent {
  static let title: LocalizedStringResource = ${q(c.fr[0])}
  static let isDiscoverable: Bool = false
  static let openAppWhenRun: Bool = true
  func perform() async throws -> some IntentResult & OpensIntent {
    return .result(opensIntent: OpenURLIntent(URL(string: ${q(c.url)})!))
  }
}`).join("\n");
}

function swift() {
  return `
${MARK}
${intents()}
enum BayyinControlText {
  static var fr: Bool { (Locale.preferredLanguages.first ?? "").hasPrefix("fr") }
${CONTROLS.map((c) => `  static var ${c.kind}: String { fr ? ${q(c.fr[0])} : ${q(c.en[0])} }
  static var ${c.kind}Desc: String { fr ? ${q(c.fr[1])} : ${q(c.en[1])} }`).join("\n")}
}
${CONTROLS.map((c) => `
@available(iOS 18.0, *)
struct ${c.name}: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: ${q("io.github.agozel5.bayyin.control." + c.kind)}) {
      ControlWidgetButton(action: ${c.name}Intent()) {
        Label(BayyinControlText.${c.kind}, systemImage: ${q(c.icon)})
      }
    }
    .displayName(LocalizedStringResource(stringLiteral: BayyinControlText.${c.kind}))
    .description(LocalizedStringResource(stringLiteral: BayyinControlText.${c.kind}Desc))
  }
}`).join("\n")}
`;
}

// Copie des intents dans la cible de l'app (fichier + ajout au projet Xcode).
function withAppIntents(config) {
  config = withDangerousMod(config, ["ios", async (cfg) => {
    const dir = path.join(cfg.modRequest.platformProjectRoot, cfg.modRequest.projectName);
    fs.writeFileSync(path.join(dir, INTENTS_FILE), `// Généré par plugins/with-control-widgets.js\nimport AppIntents\nimport Foundation\n${intents()}\n`);
    return cfg;
  }]);
  return withXcodeProject(config, (cfg) => {
    const name = cfg.modRequest.projectName;
    const filepath = `${name}/${INTENTS_FILE}`;
    if (!cfg.modResults.hasFile(filepath)) {
      IOSConfig.XcodeUtils.addBuildSourceFileToGroup({ filepath, groupName: name, project: cfg.modResults });
    }
    return cfg;
  });
}

module.exports = function withControlWidgets(config) {
  config = withAppIntents(config);
  return withDangerousMod(config, ["ios", async (cfg) => {
    const file = path.join(cfg.modRequest.platformProjectRoot, "ExpoWidgetsTarget", "index.swift");
    if (!fs.existsSync(file)) throw new Error("with-control-widgets : index.swift introuvable — le plugin doit être placé avant expo-widgets dans app.json");
    let s = fs.readFileSync(file, "utf8");
    if (s.includes(MARK)) return cfg;
    if (!/import AppIntents/.test(s)) s = s.replace("import SwiftUI\n", "import SwiftUI\nimport AppIntents\n");
    const head = /struct ExportWidgets0: WidgetBundle \{\n\s*var body: some Widget \{\n/;
    if (!head.test(s)) throw new Error("with-control-widgets : bundle ExportWidgets0 introuvable dans index.swift");
    s = s.replace(head, (m) => `${m}    if #available(iOS 18.0, *) {\n${CONTROLS.map((c) => `      ${c.name}()`).join("\n")}\n    }\n`);
    fs.writeFileSync(file, s + swift());
    return cfg;
  }]);
};
