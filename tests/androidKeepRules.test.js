const { addKeepRules } = require('../plugins/withAndroidKeepRules');

describe('R8 keep rules for Android release builds', () => {
  test('keeps the empty constructor of Room databases (WorkManager crashed at launch without it)', () => {
    const result = addKeepRules('# Add any project specific keep options here:\n');
    expect(result).toContain('-keep class * extends androidx.room.RoomDatabase { <init>(); }');
    expect(result.startsWith('# Add any project specific keep options here:')).toBe(true);
  });

  test('adds them only once, however many times prebuild runs', () => {
    const once = addKeepRules('');
    expect(addKeepRules(once)).toBe(once);
  });
});
