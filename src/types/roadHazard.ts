export type RoadHazardType = 'radar' | 'gravel' | 'roadwork' | 'police';

export interface RoadHazard {
  id: string;
  type: RoadHazardType;
  title: string;
  latitude: number;
  longitude: number;
  createdAt: string;
}
