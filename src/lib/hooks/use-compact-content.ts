import { useWindowDimensions } from 'react-native';

export function useCompactContent() {
  const { width, fontScale } = useWindowDimensions();
  const contentWidth = Math.min(width < 600 ? width : width - 100, 720);
  return contentWidth / fontScale < 280;
}
