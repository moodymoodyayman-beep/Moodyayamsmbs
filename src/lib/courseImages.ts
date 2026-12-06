import loginBackdropImg from '../assets/images/login_academy_backdrop_1794737130592.jpg';
import fullstackImg from '../assets/images/course_fullstack_arch_1794737130612.jpg';
import uiSystemsImg from '../assets/images/course_ui_systems_1794737130797.jpg';
import motionCraftImg from '../assets/images/course_motion_craft_1794737131507.jpg';

export const LOGIN_BACKDROP_SRC = loginBackdropImg;

export const COVER_PRESETS: Array<{ key: string; label: string; src: string }> = [
  { key: 'preset:fullstack', label: 'هندسة وتطوير البرمجيات', src: fullstackImg },
  { key: 'preset:ui', label: 'تصميم الواجهات والشبكات', src: uiSystemsImg },
  { key: 'preset:motion', label: 'إنتاج الفيديو والمونتاج', src: motionCraftImg },
];

export function resolveCourseCoverSrc(coverValue: string): string {
  const preset = COVER_PRESETS.find((p) => p.key === coverValue);
  if (preset) return preset.src;
  return coverValue;
}
