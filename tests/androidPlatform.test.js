import { render, screen } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';
import { ANDROID_MAX_FONT_SCALE, inputMaxFontScale, Text } from '../src/components/Text';
import { FIELD_MIN_HEIGHT, HudField, HudFieldRow } from '../src/components/hud/HudField';
import { FormSheet } from '../src/screens/components/maintenance/FormParts';
import { SavePlanModal } from '../src/screens/components/planner/PlannerDialogs';
import { PlannerFields } from '../src/screens/components/planner/PlannerFields';
import { isCompactWindow } from '../src/screens/components/tracker/trackerLayout';
import { platformMapProps } from '../src/shared/mapPlatform';
import { colors, fonts, mapPalettes } from '../src/shared/theme';
import { darkMapStyle, softDarkMapStyle } from '../src/utils/darkMapStyle';

jest.mock('react-native-maps', () => require('./helpers/mapsMock'));

afterEach(() => jest.restoreAllMocks());

describe('maps per platform', () => {
  test('iPhone: nothing added, Apple Maps stays as it is', () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    expect(platformMapProps()).toEqual({});
  });

  test('Android: Google Maps with the dark HUD style and without Google\'s own buttons', () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    expect(platformMapProps()).toEqual({
      provider: 'google',
      customMapStyle: darkMapStyle,
      showsMyLocationButton: false,
      toolbarEnabled: false,
    });
  });

  test('the Google style uses only theme colours', () => {
    const themeColours = new Set([...Object.values(colors), ...Object.values(mapPalettes.contrast), ...Object.values(mapPalettes.soft)]);
    for (const style of [darkMapStyle, softDarkMapStyle]) {
      for (const rule of style) {
        for (const styler of rule.stylers) {
          if ('color' in styler) expect(themeColours.has(styler.color)).toBe(true);
        }
      }
    }
  });

  // Relative luminance and contrast ratio (WCAG).
  const luminance = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => {
    const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (high + 0.05) / (low + 0.05);
  };

  test.each(['contrast', 'soft'])('map "%s": readable at a glance and the ride line still stands out', (name) => {
    const palette = mapPalettes[name];
    // Not pure black: the HUD panels (black) still stand out over the map.
    expect(palette.land).not.toBe(colors.background);
    // Labels read well over the land; streets and main roads are clearly visible.
    expect(contrast(palette.label, palette.land)).toBeGreaterThanOrEqual(name === 'contrast' ? 12 : 9);
    expect(contrast(palette.street, palette.land)).toBeGreaterThanOrEqual(name === 'contrast' ? 2.5 : 1.8);
    expect(contrast(palette.highway, palette.land)).toBeGreaterThanOrEqual(name === 'contrast' ? 2.5 : 1.8);
    // The muted orange of the main roads stays well below the bright orange of the recorded ride.
    expect(contrast(colors.recording, palette.highway)).toBeGreaterThanOrEqual(1.7);
  });

  test('the contrast variant is stronger than the soft one', () => {
    const { contrast: strong, soft } = mapPalettes;
    expect(contrast(strong.street, strong.land)).toBeGreaterThan(contrast(soft.street, soft.land));
    expect(contrast(strong.label, strong.land)).toBeGreaterThan(contrast(soft.label, soft.land));
  });
});

describe('text and layout on Android', () => {
  test('iPhone: Text passes everything through as before', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    await render(<Text style={{ fontFamily: fonts.figures, fontSize: 40 }}>82</Text>);
    const text = screen.getByText('82');
    expect(text.props.maxFontSizeMultiplier).toBeUndefined();
    expect(StyleSheet.flatten(text.props.style).includeFontPadding).toBeUndefined();
    expect(inputMaxFontScale()).toBeUndefined();
  });

  test('Android: the system font scale is capped and the HUD fonts lose the extra padding', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await render(
      <>
        <Text style={{ fontFamily: fonts.figures, fontSize: 40 }}>82</Text>
        <Text style={{ fontSize: 15 }}>Origen</Text>
        <Text maxFontSizeMultiplier={1}>SALIDA</Text>
      </>,
    );
    const figure = screen.getByText('82');
    expect(figure.props.maxFontSizeMultiplier).toBe(ANDROID_MAX_FONT_SCALE);
    expect(StyleSheet.flatten(figure.props.style)).toMatchObject({ fontSize: 40, includeFontPadding: false });
    // The system font keeps its padding (accents on capitals); a limit of its own wins.
    expect(StyleSheet.flatten(screen.getByText('Origen').props.style).includeFontPadding).toBeUndefined();
    expect(screen.getByText('SALIDA').props.maxFontSizeMultiplier).toBe(1);
    expect(inputMaxFontScale()).toBe(ANDROID_MAX_FONT_SCALE);
  });

  test('compact layout: iPhone by height alone; Android also with a large system font', () => {
    expect(isCompactWindow(667, 1, 'ios')).toBe(true);
    expect(isCompactWindow(852, 1.3, 'ios')).toBe(false);
    expect(isCompactWindow(800, 1, 'android')).toBe(false);
    expect(isCompactWindow(800, 1.15, 'android')).toBe(true);
    expect(isCompactWindow(1100, 2, 'android')).toBe(false);
  });

  test('compact layout: Android phones narrower than any iPhone (360 dp) too; iPhone never by width', () => {
    expect(isCompactWindow(800, 1, 'android', 360)).toBe(true);
    expect(isCompactWindow(900, 1, 'android', 412)).toBe(false);
    expect(isCompactWindow(852, 1, 'ios', 360)).toBe(false);
  });

  test('Planificar compact (Android): each field is one line, with the label at its left', async () => {
    const props = {
      originText: 'Mi ubicación actual',
      destinationText: '',
      selecting: 'destination',
      searchingField: null,
      canUseGps: true,
      onFocus: jest.fn(),
      onChangeText: jest.fn(),
      onSubmit: jest.fn(),
      onUseGps: jest.fn(),
    };
    const view = await render(<PlannerFields {...props} />);
    const labelStyle = (label) => StyleSheet.flatten(screen.getByText(label).props.style);
    expect(labelStyle('ORIGEN').width).toBeUndefined();
    await view.rerender(<PlannerFields {...props} compact />);
    // The label takes a fixed column at the left of the text.
    expect(labelStyle('ORIGEN').width).toBe(64);
    expect(labelStyle('DESTINO').width).toBe(64);
    expect(screen.getByLabelText('Destino')).toBeTruthy();
  });
});

describe('keyboard on Android', () => {
  // Expo apps are edge to edge on Android: the window no longer shrinks for the
  // keyboard, so the forms must move up by themselves, as on iPhone.
  // Records what each screen asks of KeyboardAvoidingView.
  const recordBehaviors = () => {
    const behaviors = [];
    const ReactNative = require('react-native');
    const { View } = ReactNative;
    jest.spyOn(ReactNative, 'KeyboardAvoidingView', 'get').mockReturnValue(({ behavior, children, style, testID }) => {
      behaviors.push(behavior);
      return <View testID={testID} style={style}>{children}</View>;
    });
    return behaviors;
  };
  const savePlanDialog = (
    <SavePlanModal visible name="" onChangeName={jest.fn()} error={null} busy={false} onSave={jest.fn()} onClose={jest.fn()} />
  );

  test('the forms move up for the keyboard on Android too', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const behaviors = recordBehaviors();
    await render(
      <FormSheet title="Repostar" onClose={jest.fn()} onSave={jest.fn()} saving={false} error={null}>
        <></>
      </FormSheet>,
    );
    expect(behaviors.length).toBeGreaterThanOrEqual(1);
    expect(behaviors.every((behavior) => behavior === 'padding')).toBe(true);
  });

  test('"Guardar ruta" on Android: the card at the top, above the keyboard, and the name field is not flex: 1', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const behaviors = recordBehaviors();
    await render(savePlanDialog);
    // A Modal is its own window: no padding on top of whatever the phone already does.
    expect(behaviors.every((behavior) => behavior === undefined)).toBe(true);
    expect(StyleSheet.flatten(screen.getByTestId('save-plan-backdrop').props.style).justifyContent).toBe('flex-start');
    // With flex: 1 the box shrank to its padding on the phone and the text drew under the buttons.
    expect(fieldFlexes('Nombre de la ruta planificada')).not.toContain(1);
  });

  // The flex of a field's box (the panel around the input) and of the wrapper
  // HudFieldRow puts it in, if any: the views the field itself styles.
  const fieldFlexes = (label) => {
    const box = screen.getByLabelText(label).parent;
    return [box, box.parent]
      .map((node) => StyleSheet.flatten(node.props.style)?.flex)
      .filter((flex) => flex !== undefined);
  };
  const twoFields = (
    <>
      <HudField label="SOLO" value="" onChangeText={jest.fn()} />
      <HudFieldRow>
        <HudField label="IZQUIERDA" value="" onChangeText={jest.fn()} />
        <HudField label="DERECHA" value="" onChangeText={jest.fn()} />
      </HudFieldRow>
    </>
  );

  // Build 7 of the iPhone kept flex: 1 on stacked fields and "Guardar ruta" shrank
  // its field to a line (the text drew under the buttons): checked on both platforms.
  test.each(['ios', 'android'])('HudField on %s: a stacked field takes its own height; side by side, equal shares', async (os) => {
    jest.replaceProperty(Platform, 'OS', os);
    await render(twoFields);
    expect(fieldFlexes('SOLO')).not.toContain(1);
    expect(fieldFlexes('IZQUIERDA')).toContain(1);
    expect(fieldFlexes('DERECHA')).toContain(1);
  });

  test.each(['ios', 'android'])('"Guardar ruta" on %s: the name field is not flex: 1 and never shorter than a label and a line', async (os) => {
    jest.replaceProperty(Platform, 'OS', os);
    await render(savePlanDialog);
    expect(fieldFlexes('Nombre de la ruta planificada')).not.toContain(1);
    const box = StyleSheet.flatten(screen.getByLabelText('Nombre de la ruta planificada').parent.props.style);
    expect(box.minHeight).toBe(FIELD_MIN_HEIGHT);
    expect(FIELD_MIN_HEIGHT).toBeGreaterThanOrEqual(72);
  });

  test('"Guardar ruta" on Android: what is typed shows and GUARDAR saves it', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const { useState } = require('react');
    const { fireEvent } = require('@testing-library/react-native');
    const onSave = jest.fn();
    function Dialog() {
      const [name, setName] = useState('');
      return <SavePlanModal visible name={name} onChangeName={setName} error={null} busy={false} onSave={() => onSave(name)} onClose={jest.fn()} />;
    }
    await render(<Dialog />);
    const field = screen.getByLabelText('Nombre de la ruta planificada');
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
    await fireEvent.changeText(field, 'Vuelta por la sierra');
    expect(screen.getByLabelText('Nombre de la ruta planificada').props.value).toBe('Vuelta por la sierra');
    await fireEvent.press(screen.getByRole('button', { name: 'Guardar' }));
    expect(onSave).toHaveBeenCalledWith('Vuelta por la sierra');
  });

  test('"Guardar ruta" on iPhone: centred and moving up with padding, as before', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const behaviors = recordBehaviors();
    await render(savePlanDialog);
    expect(behaviors.every((behavior) => behavior === 'padding')).toBe(true);
    expect(StyleSheet.flatten(screen.getByTestId('save-plan-backdrop').props.style).justifyContent).toBe('center');
  });
});
