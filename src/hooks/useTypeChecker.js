import { useState, useEffect, useRef } from "react";
import { runSource, JSSyntaxError } from "../lib/typeCheckerBridge.js";

export function useTypeChecker(code, delay = 300) {
  const [result, setResult] = useState({
    errors: [],
    warnings: [],
    typeFlows: {},
    ok: true,
    syntaxError: null,
  });
  const timerRef = useRef(null);

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);

    timerRef.current = setTimeout(() => {
      if (!code.trim()) {
        setResult({
          errors: [],
          warnings: [],
          typeFlows: {},
          ok: true,
          syntaxError: null,
        });
        return;
      }
      try {
        const res = runSource(code);
        setResult({
          errors: res.errors,
          warnings: res.warnings,
          typeFlows: res.typeFlows,
          ok: res.ok,
          syntaxError: null,
        });
      } catch (e) {
        if (e instanceof JSSyntaxError) {
          setResult({
            errors: [],
            warnings: [],
            typeFlows: {},
            ok: false,
            syntaxError: e,
          });
        } else {
          setResult({
            errors: [],
            warnings: [],
            typeFlows: {},
            ok: false,
            syntaxError: { errors: [e.message || String(e)] },
          });
        }
      }
    }, delay);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [code, delay]);

  return result;
}
