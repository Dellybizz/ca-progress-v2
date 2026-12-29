const cssMotionProperty = /^(?:-webkit-)?(?:animation|transition)(?:-(?:duration|delay|timing-function))?$/i;
const loadingClock = /var\(\s*--motion-(?:spinner|shimmer)\b/;
const motionAlias = /^--[\w-]*(?:duration|timing|easing|motion)[\w-]*$/i;
const literalTiming = /(?<![\w.-])-?(?:\d*\.\d+|\d+)(?:ms|s)\b|\b(?:cubic-bezier|steps|linear)\(|(?<![\w-])(?:ease(?:-in-out|-in|-out)?|linear|step-start|step-end)(?![\w-])/i;

/** Shared UI CSS consumes timings and curves from the same registry as the public mirror. */
export function unmanagedMotion(declarations) {
  return declarations.flatMap(([property, value]) => {
    if (!(cssMotionProperty.test(property) || motionAlias.test(property))) return [];
    return (literalTiming.test(value) || loadingClock.test(value)) ? [property + ": " + value.trim()] : [];
  });
}
