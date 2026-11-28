// Photo de la liste d'ingrédients -> texte (OCR) -> analyse.
// La lecture se fait sur le téléphone avec Tesseract.js, exécuté dans une WebView invisible
// (même moteur et même prétraitement que la version web).
import React, { useEffect, useRef, useState } from "react";
import { View, TextInput, ScrollView, Pressable, KeyboardAvoidingView, Platform, Image } from "react-native";
import { Text } from "./Text";
import SafeWebView, { safeJson, PAGE_BASE } from "./SafeWebView";
import * as ImagePicker from "expo-image-picker";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Art, Glyph } from "./Art";
import { mascot } from "../../../public/lib/mascot.js";
import { Txt, H2, Muted, Btn, Message } from "./ui";
import { C, R, dir, lift } from "../theme";
import { t, getLang } from "../i18n";
import { present, additivesFromText, cleanOcrText, ingredientLike } from "../core";
import { getSettings, setLocal, addToHistory } from "../storage";

const OCR_LANGS = { fr: "fra+eng", en: "eng+fra", tr: "tur+eng", ar: "ara+eng" };

// Lecture par le téléphone (Apple Vision, Google ML Kit) : instantanée et sans réseau.
// L'arabe et les échecs passent par Tesseract (même moteur que la version web).
export async function nativeText(uri, { arabicOk = false } = {}) {
  if (Platform.OS === "web" || (getLang() === "ar" && !arabicOk)) return null;
  try {
    const X = require("expo-text-extractor");
    if (X.isSupported === false) return null;
    const lines = await X.extractTextFromImage(uri);
    const text = (lines || []).join("\n");
    return text.replace(/[^\p{L}]/gu, "").length >= 12 ? text : null;
  } catch {
    return null;
  }
}

export const ocrHtml = (img, langs) => `<!doctype html><html><head><meta name="viewport" content="width=device-width"></head><body>
<script src="https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js"></script>
<script>
const send = (o) => window.ReactNativeWebView.postMessage(JSON.stringify(o));
window.onerror = (m) => send({ type: "error", message: String(m) });
async function prepare(src) {
  const img = await new Promise((ok, ko) => { const i = new Image(); if (/^https?:/.test(src)) i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => ko(new Error("image")); i.src = src; });
  const longest = Math.max(img.naturalWidth, img.naturalHeight);
  const scale = longest > 2200 ? 2200 / longest : longest < 1000 ? 1000 / longest : 1;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = data.data;
  const hist = new Uint32Array(256);
  for (let i = 0; i < px.length; i += 4) {
    const g = (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000;
    px[i] = px[i + 1] = px[i + 2] = g;
    hist[g | 0]++;
  }
  const total = px.length / 4;
  let lo = 0, hi = 255, acc = 0;
  while (lo < 255 && (acc += hist[lo]) < total * 0.01) lo++;
  acc = 0;
  while (hi > 0 && (acc += hist[hi]) < total * 0.01) hi--;
  const range = Math.max(1, hi - lo);
  for (let i = 0; i < px.length; i += 4) {
    const v = Math.max(0, Math.min(255, ((px[i] - lo) * 255) / range));
    px[i] = px[i + 1] = px[i + 2] = v;
  }
  ctx.putImageData(data, 0, 0);
  return canvas;
}
(async () => {
  try {
    if (!window.Tesseract) throw new Error("tesseract");
    const canvas = await prepare(${safeJson(img)});
    const worker = await Tesseract.createWorker(${safeJson(langs)}, 1, {
      logger: (m) => { if (m && m.status === "recognizing text") send({ type: "progress", n: Math.round((m.progress || 0) * 100) }); },
    });
    const { data } = await worker.recognize(canvas);
    // Lignes avec leur position (proportions de l'image) : la carte de restaurant les surligne sur la photo
    const W = canvas.width, H = canvas.height;
    const lines = ((data && data.lines) || []).slice(0, 400).map((l) => ({ t: l.text, x0: l.bbox.x0 / W, y0: l.bbox.y0 / H, x1: l.bbox.x1 / W, y1: l.bbox.y1 / H, c: l.confidence }));
    const words = ((data && data.words) || []).slice(0, 2500).map((w) => ({ t: w.text, x0: w.bbox.x0 / W, y0: w.bbox.y0 / H, x1: w.bbox.x1 / W, y1: w.bbox.y1 / H }));
    send({ type: "done", text: (data && data.text) || "", lines, words });
    worker.terminate();
  } catch (e) {
    send({ type: "error", message: String((e && e.message) || e) });
  }
})();
</script></body></html>`;

export default function OcrFlow({ code, photo, onDone, onClose }) {
  const insets = useSafeAreaInsets();
  // step : photo | reading | review | empty | error
  const [step, setStep] = useState("photo");
  const [html, setHtml] = useState(null);
  const [progress, setProgress] = useState(0);
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [shot, setShot] = useState(null); // photo prise, montrée sous le texte lu
  const [odd, setOdd] = useState(false); // le texte ne ressemble pas à une liste d'ingrédients
  const timer = useRef(null);

  const takePhoto = async () => {
    setStep("photo");
    setHtml(null);
    setShot(null);
    setOdd(false);
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return setStep("denied");
      const res = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.6, base64: true, exif: false });
      if (res.canceled || !res.assets || !res.assets[0] || !res.assets[0].base64) return onClose();
      const a = res.assets[0];
      const mime = a.mimeType || "image/jpeg";
      setShot(a.uri);
      setProgress(0);
      setStep("reading");
      const quick = await nativeText(a.uri);
      if (quick) {
        const clean = cleanOcrText(quick);
        if (clean && clean.replace(/[^\p{L}]/gu, "").length >= 6) {
          setOdd(!ingredientLike(quick));
          setText(clean);
          setStep("review");
          return;
        }
      }
      setHtml(ocrHtml(`data:${mime};base64,${a.base64}`, OCR_LANGS[getLang()] || OCR_LANGS.fr));
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setStep((s) => (s === "reading" ? "error" : s)), 120000);
    } catch {
      setStep("error");
    }
  };

  // Photo des ingrédients déjà publiée sur Open Food Facts : lue directement, sans appareil photo
  const readPhoto = () => {
    setProgress(0);
    setStep("reading");
    const url = String(photo).replace(/\.(100|200|400)\.jpg$/, ".full.jpg");
    if (!/^https:\/\/[a-z.]*open(food|beauty)facts\.org\//.test(url)) return setStep("error"); // seulement les photos d'Open Food Facts
    setHtml(ocrHtml(url, OCR_LANGS[getLang()] || OCR_LANGS.fr));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setStep((s) => (s === "reading" ? "error" : s)), 120000);
  };
  useEffect(() => {
    if (photo) readPhoto(); else takePhoto();
    return () => clearTimeout(timer.current);
  }, []);

  const onMessage = (e) => {
    let msg;
    try {
      msg = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (msg.type === "progress") setProgress(Math.max(0, Math.min(100, Number(msg.n) || 0)));
    if (msg.type === "done") {
      clearTimeout(timer.current);
      setHtml(null);
      const clean = cleanOcrText(String(msg.text || "").slice(0, 20000));
      if (!clean || clean.replace(/[^\p{L}]/gu, "").length < 6) return setStep("empty");
      setOdd(!ingredientLike(String(msg.text || "")));
      setText(clean);
      setStep("review");
    }
    if (msg.type === "error") {
      clearTimeout(timer.current);
      setHtml(null);
      setStep("error");
    }
  };

  const analyze = () => {
    const body = text.trim();
    if (!body) return;
    const raw = {
      code: code || `local-${Date.now()}`,
      product_name: name.trim() || t("ocr.unnamed"),
      ingredients_text: body,
      additives_tags: additivesFromText(body),
      categories_tags: [],
      local: true,
      ...(photo ? { ocr_from: "off" } : {}),
    };
    if (code) setLocal(code, raw);
    const p = present(raw, getSettings());
    addToHistory(p);
    onDone(p, !!code);
  };

  const field = {
    borderWidth: 1, borderColor: C.line, borderRadius: R.md, padding: 14, fontSize: 16, color: C.fg, backgroundColor: C.surface,
    textAlign: dir().ta, writingDirection: dir().rtl ? "rtl" : "ltr",
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={{ paddingTop: insets.top + 8, flexDirection: dir().row, alignItems: "center", gap: 6, paddingHorizontal: 16, paddingBottom: 6 }}>
        <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("sheet.back")} style={{ padding: 4, transform: [{ scaleX: dir().rtl ? -1 : 1 }] }}>
          <Glyph paths='<path d="M15 5l-7 7 7 7"/>' size={24} color={C.fg} width={2.2} />
        </Pressable>
        <Text accessibilityRole="header" numberOfLines={1} style={{ flex: 1, fontSize: 22, fontWeight: "800", letterSpacing: -0.3, color: C.fg, textAlign: dir().ta }}>{t("ocr.title")}</Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: 18, gap: 14, paddingBottom: 30 + insets.bottom }} keyboardShouldPersistTaps="handled">
        {step === "photo" || step === "reading" ? (
          <View style={[{ backgroundColor: C.surface, borderRadius: R.xl, padding: 22, gap: 12, alignItems: "center" }, lift()]}>
            <Art xml={mascot("search", { size: 120 })} size={120} />
            <Txt style={{ fontWeight: "800", fontSize: 17, textAlign: "center" }}>{progress ? t("ocr.reading", { n: progress }) : t("ocr.loading")}</Txt>
            <Muted style={{ fontSize: 14, textAlign: "center" }}>{t("ocr.loading_note")}</Muted>
            <View style={{ alignSelf: "stretch", height: 8, borderRadius: 4, backgroundColor: C.tint2, overflow: "hidden", flexDirection: dir().row }}>
              <View style={{ width: `${Math.max(3, progress)}%`, backgroundColor: C.brand, borderRadius: 4 }} />
            </View>
          </View>
        ) : null}

        {step === "review" ? (
          <>
            <H2>{t("ocr.review")}</H2>
            <Muted>{photo ? t("offocr.crop_hint") : t("ocr.review_hint")}</Muted>
            {shot || photo ? <Image source={{ uri: shot || photo }} resizeMode="cover" accessibilityIgnoresInvertColors style={{ height: 140, borderRadius: R.md, backgroundColor: C.surface }} /> : null}
            {odd ? <Txt style={{ color: C.doubt, fontWeight: "700" }}>{t("ocr.not_list")}</Txt> : null}
            <TextInput value={text} onChangeText={setText} multiline autoCorrect={false} spellCheck={false} style={[field, { minHeight: 180, textAlignVertical: "top" }]} />
            <Muted style={{ fontSize: 14 }}>{t("ocr.name")}</Muted>
            <TextInput value={name} onChangeText={setName} style={field} returnKeyType="done" />
            <Btn title={t("ocr.analyze")} onPress={analyze} />
            <Btn title={t("ocr.retake")} kind="soft" icon="camera" onPress={takePhoto} />
          </>
        ) : null}

        {step === "empty" ? (
          <Message title={t("ocr.empty.t")} text={t("ocr.empty.p")}>
            <Btn title={t("ocr.retake")} icon="camera" onPress={takePhoto} />
          </Message>
        ) : null}

        {step === "error" ? (
          <Message title={t("msg.reader_error.t")} text={t("ocr.error.p")}>
            <Btn title={t("msg.retry")} icon={photo ? "doc" : "camera"} onPress={photo ? readPhoto : takePhoto} />
          </Message>
        ) : null}

        {step === "denied" ? (
          <Message title={t("cam.err.denied.t")} text={t("cam.err.denied.p")}>
            <Btn title={t("msg.retry")} onPress={takePhoto} />
          </Message>
        ) : null}
      </ScrollView>

      {html ? (
        <View style={{ position: "absolute", width: 1, height: 1, opacity: 0, left: 0, bottom: 0 }} pointerEvents="none">
          <SafeWebView
            source={{ html, baseUrl: PAGE_BASE }}
            onMessage={onMessage}
            onError={() => setStep("error")}
          />
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
