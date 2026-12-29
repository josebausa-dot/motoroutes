import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { HudButton, HudField, HudFieldValue, HudHeader, HudLabel, HudPanel, cornerMaskPath, cutCornerPath } from '../src/components/hud';
import { colors, fonts } from '../src/shared/theme';

const flat = (element) => StyleSheet.flatten(element.props.style) ?? {};
/** Host elements matching a predicate, searched from the root. */
function findHosts(predicate, node = screen.root, found = []) {
  if (predicate(node)) found.push(node);
  for (const child of node.children ?? []) if (typeof child === 'object') findHosts(predicate, child, found);
  return found;
}

describe('HUD shapes', () => {
  test('a panel cut at the top right and bottom left by default', () => {
    expect(cutCornerPath(100, 50, 10)).toBe('M 0 0 L 90 0 L 100 10 L 100 50 L 10 50 L 0 40 Z');
    expect(cutCornerPath(100, 50, 10, ['tl'])).toBe('M 0 10 L 10 0 L 100 0 L 100 50 L 0 50 Z');
    // The cut never goes past half of the shorter side.
    expect(cutCornerPath(20, 10, 30, ['br'])).toBe('M 0 0 L 20 0 L 20 5 L 15 10 L 0 10 Z');
    expect(cornerMaskPath(100, 50, 10)).toBe('M 90 0 L 100 0 L 100 10 Z M 0 40 L 10 50 L 0 50 Z');
  });

  test('the panel draws itself once it knows its size; a map panel clips and masks its corners', async () => {
    await render(<HudPanel testID="panel" clipContent />);
    const panel = screen.getByTestId('panel');
    expect(flat(panel).overflow).toBe('hidden');
    await fireEvent(panel, 'layout', { nativeEvent: { layout: { width: 200, height: 100, x: 0, y: 0 } } });
    expect(findHosts((node) => node.props.d === cornerMaskPath(200, 100, 14)).length).toBeGreaterThan(0);
  });
});

describe('HUD components', () => {
  test('HudButton: 56 pt by default (never under 44), says its label, and does nothing while disabled', async () => {
    const onPress = jest.fn();
    await render(<HudButton label="INICIAR" icon="play" accessibilityLabel="Iniciar ruta" onPress={onPress} height={30} />);
    const button = screen.getByRole('button', { name: 'Iniciar ruta' });
    expect(findHosts((node) => flat(node).height === 44).length).toBeGreaterThan(0);
    await fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(flat(screen.getByText('INICIAR')).color).toBe(colors.onPrimary);

    const later = jest.fn();
    await render(<HudButton variant="secondary" label="FIN" disabled onPress={later} />);
    expect(screen.getByRole('button', { name: 'FIN' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'FIN' }));
    expect(later).not.toHaveBeenCalled();
    expect(flat(screen.getByText('FIN')).color).toBe(colors.text);
  });

  test('HudLabel: the MR // mark in mono and lime', async () => {
    await render(<HudLabel code="01" text="COCKPIT / GRABACIÓN" />);
    expect(screen.getByText('MR // 01')).toBeOnTheScreen();
    expect(flat(screen.getByText('COCKPIT / GRABACIÓN'))).toMatchObject({ fontFamily: fonts.mono, color: colors.data });
    expect(screen.getByLabelText('cockpit, grabación')).toBeOnTheScreen();
  });

  test('HudHeader: the title is a header in Barlow Condensed; the diagonal bars are hidden from VoiceOver', async () => {
    await render(<HudHeader title="SALIDA" code="01" section="COCKPIT / LISTO" />);
    const title = screen.getByRole('header');
    expect(title).toHaveTextContent('SALIDA');
    expect(flat(title)).toMatchObject({ fontFamily: fonts.display, fontSize: 56, color: colors.title });
    expect(screen.queryByTestId('hud-header-bars')).not.toBeOnTheScreen();
    expect(screen.getByTestId('hud-header-bars', { includeHiddenElements: true })).toBeTruthy();
    await render(<HudHeader title="SALIDA" code="01" section="COCKPIT / LISTO" compact />);
    expect(flat(screen.getByRole('header')).fontSize).toBe(40);
  });
});

describe('HUD form fields (Figma "Nueva quedada", "Editar moto", "Repostar")', () => {
  test('the label in mono over the input; VoiceOver reads the label or the one given', async () => {
    const onChangeText = jest.fn();
    await render(<HudField label="LITROS" note="cerca de ti" value="13,2" onChangeText={onChangeText} />);
    expect(flat(screen.getByText('LITROS'))).toMatchObject({ fontFamily: fonts.mono, color: colors.textMuted });
    expect(flat(screen.getByText('cerca de ti')).color).toBe(colors.data);
    await fireEvent.changeText(screen.getByLabelText('LITROS'), '14');
    expect(onChangeText).toHaveBeenCalledWith('14');

    await render(<HudField label="MARCA" accessibilityLabel="Marca" value="" />);
    expect(screen.getByLabelText('Marca')).toBeTruthy();
    await render(<HudFieldValue label="€ / LITRO" value="1,62 (calculado)" />);
    expect(screen.getByLabelText('€ / LITRO: 1,62 (calculado)')).toBeTruthy();
  });

  test('a header can carry a control instead of the bars (the account in Quedadas)', async () => {
    const { Text } = require('react-native');
    await render(<HudHeader title="Quedadas" code="04" section="RED / SALIDAS EN GRUPO" accessory={<Text>J</Text>} />);
    expect(screen.getByText('J')).toBeTruthy();
    expect(screen.queryByTestId('hud-header-bars', { includeHiddenElements: true })).toBeNull();
  });
});
