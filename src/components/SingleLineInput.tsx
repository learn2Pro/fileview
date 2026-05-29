// A minimal single-line text input driven by a raw useInput handler. Shared by
// the in-file find box, global search box, and the command bar. Keeping it
// custom (rather than ink-text-input) keeps input routing uniform with the
// rest of the app's mode gating.
import React from 'react';
import { Box, Text, useInput } from 'ink';

interface Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit: (value: string) => void;
  onCancel: () => void;
  isActive: boolean;
  color?: string;
}

export function SingleLineInput({
  label,
  value,
  onChange,
  onSubmit,
  onCancel,
  isActive,
  color = 'yellow',
}: Props) {
  useInput(
    (input, key) => {
      if (key.return) {
        onSubmit(value);
      } else if (key.escape) {
        onCancel();
      } else if (key.backspace || key.delete) {
        onChange(value.slice(0, -1));
      } else if (input && !key.ctrl && !key.meta) {
        onChange(value + input);
      }
    },
    { isActive }
  );

  return (
    <Box>
      <Text color={color} bold>
        {label}
      </Text>
      <Text>{value}</Text>
      <Text inverse> </Text>
    </Box>
  );
}
