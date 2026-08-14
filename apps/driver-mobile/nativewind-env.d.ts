/// <reference types="nativewind/types" />

// NativeWind (Tailwind for React Native) type augmentation.
//
// WHY THIS EXISTS:
// In this monorepo, `nativewind` and its dependency `react-native-css-interop`
// are hoisted to the workspace root, which also contains a *different*
// react-native copy (0.86.x). The `types.d.ts` shipped by react-native-css-interop
// therefore augments the ROOT react-native module — not the react-native@0.74.5
// installed locally for this Expo SDK 51 app. As a result, `className` never
// lands on the copy this app actually imports and `tsc --noEmit` rejects every
// `className` prop.
//
// This file lives inside the app, so its `declare module "react-native"`
// resolves to the LOCAL react-native copy. Re-declaring the augmentation here
// makes `className` (and friends) type-check on the components this app uses.
// Runtime is unaffected — Metro/Babel + the NativeWind plugin already handle
// `className`; this is purely a type-level fix.

import "react-native";

declare module "react-native" {
  interface ViewProps {
    className?: string;
    cssInterop?: boolean;
  }
  interface TextProps {
    className?: string;
    cssInterop?: boolean;
  }
  interface TextInputProps {
    className?: string;
    placeholderClassName?: string;
    cssInterop?: boolean;
  }
  interface ScrollViewProps {
    className?: string;
    contentContainerClassName?: string;
    indicatorClassName?: string;
  }
  interface TouchableWithoutFeedbackProps {
    className?: string;
    cssInterop?: boolean;
  }
  interface TouchableOpacityProps {
    className?: string;
    cssInterop?: boolean;
  }
  interface KeyboardAvoidingViewProps {
    className?: string;
    contentContainerClassName?: string;
  }
  interface ActivityIndicatorProps {
    className?: string;
  }
  interface ImagePropsBase {
    className?: string;
    cssInterop?: boolean;
  }
  interface ImageBackgroundProps {
    imageClassName?: string;
  }
  interface SwitchProps {
    className?: string;
    cssInterop?: boolean;
  }
  interface StatusBarProps {
    className?: string;
    cssInterop?: boolean;
  }
  interface InputAccessoryViewProps {
    className?: string;
    cssInterop?: boolean;
  }
  interface ModalBaseProps {
    presentationClassName?: string;
  }
  interface FlatListProps<ItemT> {
    columnWrapperClassName?: string;
  }
}
