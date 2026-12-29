import Svg, { Path } from 'react-native-svg';
import { colors } from '../shared/theme';

const VIEWBOX_WIDTH = 660;
const VIEWBOX_HEIGHT = 576;

/**
 * The MotoRoutes helmet (docs/design/casco.svg, the same as the app icon), drawn
 * `size` points high. Decorative: whatever sits next to it says "MotoRoutes".
 */
export function HelmetLogo({ size }: { size: number }) {
  return (
    <Svg
      testID="helmet-logo"
      width={(size * VIEWBOX_WIDTH) / VIEWBOX_HEIGHT}
      height={size}
      viewBox={`0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {/* Shell */}
      <Path
        d="M0 280.5C0 115.5 103.714 0 261.643 0C407.786 0 509.143 58.9286 565.714 153.214L596.357 207.429L462 315.857L591.643 351.214C619.929 360.643 636.429 388.929 660 431.357L615.214 497.357C558.643 539.786 483.214 570.429 396 575.143L169.714 537.429C68.3571 499.714 0 407.786 0 280.5Z"
        fill={colors.helmet}
      />
      {/* Opening around the visor */}
      <Path
        d="M268.714 157.929L565.714 153.214L596.357 207.429L462 315.857L393.643 299.357C337.072 282.857 301.714 235.714 268.714 157.929Z"
        fill={colors.background}
      />
      {/* Visor */}
      <Path
        d="M318.214 188.571H577.5L596.357 207.429L462 285.214L407.786 271.071C372.429 259.286 341.786 226.286 318.214 188.571Z"
        fill={colors.primary}
      />
      {/* Side stripe */}
      <Path d="M21.2144 384.214H240.429L188.571 433.714H44.7858C35.3572 417.214 28.2858 400.714 21.2144 384.214Z" fill={colors.primary} />
    </Svg>
  );
}
