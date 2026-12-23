/** 찍기 전에 브라우저 안에서 할 일을 이어 붙인다 — 함수는 글로 바뀌어 넘어가므로 바깥 변수를 쓰지 못한다. window.app 은 capture.mjs 의 openApp */
export const after = (...steps) => `(() => { ${steps.map(step => `(${step})();`).join('\n')} })()`;

/** 앱의 예시 시나리오 하나를 놓는다 (apps/mobile/mock/scenarios.ts) */
export const scenario = key => `() => window.app.get().loadScenario(${JSON.stringify(key)})`;
