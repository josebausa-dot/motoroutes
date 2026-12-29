import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { HudPanel } from '../../../components/hud/HudPanel';
import { formatDayMonthYear, formatKilometres } from '../../../shared/lib/format';
import { colors, fonts, MIN_TOUCH_SIZE } from '../../../shared/theme';
import type { MaintenanceTask, MotorcyclePapers, PaperKind } from '../../../types/maintenance';
import { maintenanceAlerts, PAPER_NAMES, paperStatus, taskStatus } from '../../../utils/maintenance';

interface MaintenanceTabProps {
  tasks: MaintenanceTask[];
  papers: MotorcyclePapers | null;
  odometerKm: number;
  now: Date;
  onOpenTask: (taskId: string) => void;
  onCompleteTask: (task: MaintenanceTask) => void;
  onOpenPaper: (kind: PaperKind) => void;
}

/** "cada 6.000 km o 12 meses", "cada 800 km", "cada 24 meses". */
export function intervalText(task: MaintenanceTask): string {
  const parts = [
    task.intervalKm !== null ? `${formatKilometres(task.intervalKm)} km` : null,
    task.intervalMonths !== null ? `${task.intervalMonths} ${task.intervalMonths === 1 ? 'mes' : 'meses'}` : null,
  ].filter(Boolean);
  return `cada ${parts.join(' o ')}`;
}

/**
 * Figma "Mantenimiento MT-07": the notice on top, one HUD row per task with its
 * figure and bar (orange when it is due), and PAPELES with the odometer.
 */
export function MaintenanceTab({ tasks, papers, odometerKm, now, onOpenTask, onCompleteTask, onOpenPaper }: MaintenanceTabProps) {
  const alerts = maintenanceAlerts(tasks, papers, odometerKm, now);
  return (
    <View style={styles.tab}>
      {alerts.length > 0 ? (
        <HudPanel corners={['tr']} cut={10} fill={colors.primarySurface} borderColor={colors.primaryBorder} style={styles.alert}>
          <View accessibilityRole="alert" style={styles.alertRow}>
            <MaterialCommunityIcons name="alert" size={18} color={colors.primary} />
            <Text style={styles.alertText}>
              {alerts[0]}{alerts.length > 1 ? ` · y ${alerts.length - 1} más` : ''}
            </Text>
          </View>
        </HudPanel>
      ) : null}

      {tasks.length === 0 ? <Text style={styles.empty}>Sin tareas. Añade las que quieras seguir.</Text> : null}
      {tasks.map((task) => (
        <TaskRow key={task.id} task={task} odometerKm={odometerKm} now={now} onOpen={() => onOpenTask(task.id)} onComplete={() => onCompleteTask(task)} />
      ))}

      <Text style={styles.section}>PAPELES / ODÓMETRO {formatKilometres(odometerKm)} KM</Text>
      <HudPanel corners={['tr']} cut={10} style={styles.papers}>
        {(['itv', 'insurance'] as const).map((kind) => (
          <PaperRow
            key={kind}
            kind={kind}
            expires={kind === 'itv' ? papers?.itvExpires ?? null : papers?.insuranceExpires ?? null}
            now={now}
            onPress={() => onOpenPaper(kind)}
          />
        ))}
      </HudPanel>
    </View>
  );
}

function TaskRow({ task, odometerKm, now, onOpen, onComplete }: {
  task: MaintenanceTask;
  odometerKm: number;
  now: Date;
  onOpen: () => void;
  onComplete: () => void;
}) {
  const status = taskStatus(task, odometerKm, now);
  return (
    <HudPanel corners={['tr']} cut={10} style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${task.name}, ${intervalText(task)}. ${status.summary}`}
        accessibilityHint="Edita la tarea"
        onPress={onOpen}
        style={({ pressed }) => [styles.taskMain, pressed && styles.pressed]}
      >
        <View style={styles.taskText}>
          <Text numberOfLines={1} style={styles.taskName}>{task.name}</Text>
          <Text numberOfLines={1} style={styles.muted}>{intervalText(task)}</Text>
        </View>
        <View style={styles.figureBlock}>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[styles.figure, status.due && styles.figureDue]}>{status.figure}</Text>
          <Text style={styles.muted}>{status.caption}</Text>
        </View>
      </Pressable>
      <View style={styles.barRow}>
        <View style={styles.track}>
          <View
            testID={`bar-${task.id}`}
            style={[styles.fill, { width: `${Math.round(status.usedFraction * 100)}%` }, status.due && styles.fillDue]}
          />
        </View>
        {status.due ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Marcar ${task.name} como hecho`}
            onPress={onComplete}
            style={({ pressed }) => [styles.done, pressed && styles.pressed]}
          >
            <Text style={styles.doneText}>HECHO</Text>
          </Pressable>
        ) : null}
      </View>
    </HudPanel>
  );
}

/** ITV or insurance: the name, the date in mono and how long is left (orange when it is near). */
function PaperRow({ kind, expires, now, onPress }: { kind: PaperKind; expires: string | null; now: Date; onPress: () => void }) {
  const status = expires ? paperStatus(kind, expires, now) : null;
  const date = expires ? formatDayMonthYear(expires) : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={status && date ? `${PAPER_NAMES[kind]}: caduca el ${date}, ${status.caption}` : `${PAPER_NAMES[kind]}: añadir fecha`}
      onPress={onPress}
      style={({ pressed }) => [styles.paper, pressed && styles.pressed]}
    >
      <Text numberOfLines={1} style={styles.paperName}>{PAPER_NAMES[kind]}</Text>
      {status && date ? (
        <>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.paperDate}>{date}</Text>
          <Text numberOfLines={1} style={[styles.paperCaption, status.due && styles.dueText]}>{status.caption}</Text>
        </>
      ) : (
        <Text style={styles.addDate}>Añadir fecha</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tab: { gap: 10 },
  alert: { paddingHorizontal: 12, paddingVertical: 12 },
  alertRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  alertText: { flex: 1, color: colors.text, fontSize: 15, fontWeight: '700' },
  empty: { color: colors.textMuted, fontSize: 14 },
  card: { gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  pressed: { opacity: 0.75 },
  taskMain: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 },
  taskText: { flex: 1, minWidth: 0, gap: 2 },
  taskName: { color: colors.text, fontSize: 16, fontWeight: '700' },
  muted: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11 },
  figureBlock: { alignItems: 'flex-end', gap: 2 },
  figure: { paddingRight: 2, color: colors.data, fontFamily: fonts.figures, fontSize: 22 },
  figureDue: { color: colors.primaryText },
  dueText: { color: colors.primaryText },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  track: { flex: 1, height: 3, backgroundColor: colors.metal, overflow: 'hidden' },
  fill: { height: 3, backgroundColor: colors.data },
  fillDue: { backgroundColor: colors.primary },
  done: { minHeight: MIN_TOUCH_SIZE, justifyContent: 'center', backgroundColor: colors.primary, paddingHorizontal: 14 },
  doneText: { color: colors.onPrimary, fontSize: 13, fontWeight: '700', letterSpacing: 0.6 },
  section: { marginTop: 8, color: colors.data, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8 },
  papers: { paddingHorizontal: 12, paddingVertical: 4 },
  paper: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 },
  paperName: { width: 72, color: colors.text, fontSize: 17, fontWeight: '600' },
  paperDate: { flex: 1, color: colors.textMuted, fontFamily: fonts.mono, fontSize: 12 },
  paperCaption: { color: colors.data, fontFamily: fonts.mono, fontSize: 12 },
  addDate: { flex: 1, textAlign: 'right', color: colors.primaryText, fontSize: 14, fontWeight: '600' },
});
