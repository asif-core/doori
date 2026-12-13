// Deep-freezing makes "never mutate a match" a rule the language enforces:
// a screen that tries to change a frozen state throws instead of corrupting it.

export function deepFreeze(value) {
    if (value === null || typeof value !== "object" || Object.isFrozen(value)) return value;

    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(value[key]);

    return value;
}
