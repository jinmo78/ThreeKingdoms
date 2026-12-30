// 예상 승률 → 다음 한 수 순서로 계산해 보낸다
import { findHints, forecast, type ForecastInput } from '../engine/forecast';

const ctx = self as unknown as {
  postMessage: (msg: unknown) => void;
  onmessage: ((e: MessageEvent<{ id: number; input: ForecastInput }>) => void) | null;
};

ctx.onmessage = ({ data: { id, input } }) => {
  ctx.postMessage({ id, now: forecast(input) });
  ctx.postMessage({ id, hints: findHints(input) });
};
