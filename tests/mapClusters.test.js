import { CLUSTER_RADIUS_PX, clusterByScreenDistance, toScreen, zoomToCluster } from '../src/utils/mapClusters';

// A 400 × 800 pt map showing 0.04° around (40, -3): one point is about 0.0001°.
const viewport = { latitude: 40, longitude: -3, latitudeDelta: 0.04, longitudeDelta: 0.04, width: 400, height: 800 };
const place = (id, latitude, longitude) => ({ id, coordinate: { latitude, longitude } });

describe('grouping markers that would overlap on screen', () => {
  test('the centre of the map is the centre of the screen; corners are the corners', () => {
    const centre = toScreen({ latitude: 40, longitude: -3 }, viewport);
    expect(centre.x).toBeCloseTo(200);
    expect(centre.y).toBeCloseTo(400, 0);
    const topLeft = toScreen({ latitude: 40.02, longitude: -3.02 }, viewport);
    expect(topLeft.x).toBeCloseTo(0);
    expect(topLeft.y).toBeCloseTo(0);
  });

  test(`closer than ${CLUSTER_RADIUS_PX} px: one group with the count, at their average position`, () => {
    const a = place('a', 40, -3);
    const b = place('b', 40, -3 + 20 * 0.0001); // 20 px to the right
    const c = place('c', 40, -3 + 100 * 0.0001); // 100 px: on its own
    const clusters = clusterByScreenDistance([a, b, c], viewport);
    expect(clusters.map((cluster) => cluster.items.map((item) => item.id))).toEqual([['a', 'b'], ['c']]);
    expect(clusters[0].coordinate.longitude).toBeCloseTo(-3 + 10 * 0.0001);
    expect(clusters[1].coordinate).toEqual(c.coordinate);
  });

  test('closer in, the same places are drawn apart', () => {
    const pair = [place('a', 40, -3), place('b', 40, -3.002)];
    expect(clusterByScreenDistance(pair, viewport)).toHaveLength(1);
    expect(clusterByScreenDistance(pair, { ...viewport, latitudeDelta: 0.004, longitudeDelta: 0.004 })).toHaveLength(2);
  });

  test('before the map knows its size or region nothing is grouped', () => {
    const pair = [place('a', 40, -3), place('b', 40, -3)];
    expect(clusterByScreenDistance(pair, null)).toHaveLength(2);
    expect(clusterByScreenDistance(pair, { ...viewport, width: 0 })).toHaveLength(2);
  });

  test('tapping a group zooms three times closer on it, keeping all its places in view', () => {
    const [group] = clusterByScreenDistance([place('a', 40, -3), place('b', 40.0005, -3.001)], viewport);
    const region = zoomToCluster(group, viewport);
    expect(region.latitude).toBeCloseTo(40.00025);
    expect(region.longitude).toBeCloseTo(-3.0005);
    expect(region.latitudeDelta).toBeCloseTo(0.04 / 3);
    expect(region.longitudeDelta).toBeGreaterThanOrEqual(0.002);
  });
});
