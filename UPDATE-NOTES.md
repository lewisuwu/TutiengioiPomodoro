# Cursor / Companion / Theme Hotfix

- Cursor 48/64/80: fixed a later legacy CSS rule that forced the live companion down to 25px. The live renderer now keeps the selected pixel size, uses `object-fit: contain`, stays at one hotspot and never intercepts pointer input.
- Companion selection: cards now use the immutable `chibi{id}` identity end-to-end. Selection is no longer inferred from the gallery's unlock-sorted index; the selected card updates on the same valid click.
- Themes: all eight existing themes now select their own background illustration and readable overlay. Theme images preload on hover/focus in the picker; switching remains client-side with no reload.

Validation: 86/86 regression tests pass, including all 27 companions × 48/64/80 cursor frame checks; TypeScript check passes.
