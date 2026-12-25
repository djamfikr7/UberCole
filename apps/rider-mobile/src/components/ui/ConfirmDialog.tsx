/**
 * ConfirmDialog.tsx — Aurora-styled confirmation modal.
 *
 * Used before destructive actions (deleting a saved place, revoking a
 * session). Rendered with the React Native `Modal` so it works on native and
 * web alike (unlike `Alert.alert`, which web does not implement).
 */

import { ActivityIndicator, Modal, Text, TouchableOpacity, View } from 'react-native';

export interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Red confirm button for irreversible/destructive actions. */
  destructive?: boolean;
  /** Disables both buttons and shows a spinner on confirm. */
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  pending = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      accessibilityViewIsModal
    >
      <View
        className="flex-1 justify-center px-xl"
        style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}
      >
        <View className="bg-surface-card rounded-xl p-lg border border-border shadow-lg">
          <Text className="text-heading3 text-text-primary">{title}</Text>
          {message !== undefined && message.length > 0 && (
            <Text className="text-bodySmall text-text-secondary mt-sm">{message}</Text>
          )}

          <View className="flex-row gap-sm mt-lg">
            <TouchableOpacity
              className="flex-1 rounded-lg py-md items-center border border-border bg-surface-input"
              activeOpacity={0.7}
              onPress={onCancel}
              disabled={pending}
              accessibilityRole="button"
              accessibilityLabel={cancelLabel}
            >
              <Text className="text-button text-text-primary">{cancelLabel}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              className={`flex-1 rounded-lg py-md items-center ${
                destructive ? 'bg-brand-danger' : 'bg-brand-primary'
              } ${pending ? 'opacity-70' : ''}`}
              activeOpacity={0.8}
              onPress={onConfirm}
              disabled={pending}
              accessibilityRole="button"
              accessibilityLabel={confirmLabel}
              accessibilityState={{ disabled: pending, busy: pending }}
            >
              {pending ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text className="text-button text-text-inverse">{confirmLabel}</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}
