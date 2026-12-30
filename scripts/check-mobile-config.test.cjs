const { test, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const configurar = require("../mobile/app.config.js");
const originales = {
  APP_ENV: process.env.APP_ENV,
  EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
  EXPO_PUBLIC_EAS_PROJECT_ID: process.env.EXPO_PUBLIC_EAS_PROJECT_ID,
  GOOGLE_SERVICES_JSON: process.env.GOOGLE_SERVICES_JSON,
};
afterEach(() => {
  for (const [key, value] of Object.entries(originales)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});
for (const url of [
  "https://user:pw@e.test/api",
  "https://e.test/api?secret=x",
  "https://e.test/api#x",
  "https://e.test",
  "file:///api",
]) {
  test(`rechaza configuración antes de empaquetar: ${url}`, () => {
    process.env.APP_ENV = "preview";
    process.env.EXPO_PUBLIC_API_URL = url;
    assert.throws(() => configurar({ config: {} }));
  });
}
test("normaliza URL y conserva configuración Expo", () => {
  process.env.APP_ENV = "preview";
  process.env.EXPO_PUBLIC_API_URL = " https://e.test/api/ ";
  const resultado = configurar({ config: { name: "Escuela" } });
  assert.equal(resultado.name, "Escuela");
  assert.equal(resultado.extra.apiUrl, "https://e.test/api");
  assert.equal(resultado.extra.appEnv, "preview");
});
test("habilita push en Android solo con Firebase configurado", () => {
  process.env.APP_ENV = "preview";
  process.env.EXPO_PUBLIC_API_URL = "https://e.test/api";
  process.env.EXPO_PUBLIC_EAS_PROJECT_ID = "proyecto-qa";
  delete process.env.GOOGLE_SERVICES_JSON;
  const sinFirebase = configurar({ config: { android: { package: "iua.app" } } });
  assert.equal(sinFirebase.extra.firebaseAndroid, false);
  assert.equal(sinFirebase.extra.eas.projectId, "proyecto-qa");
  assert.deepEqual(sinFirebase.android, { package: "iua.app" });
  process.env.GOOGLE_SERVICES_JSON = "./google-services.json";
  const conFirebase = configurar({ config: { android: { package: "iua.app" } } });
  assert.equal(conFirebase.extra.firebaseAndroid, true);
  assert.equal(conFirebase.android.googleServicesFile, "./google-services.json");
});
