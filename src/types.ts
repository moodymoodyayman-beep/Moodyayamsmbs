export type UserRole = 'admin' | 'student';

export interface PlatformSettings {
  academy_name: string;
  login_headline: string;
  login_subtitle: string;
  support_contact: string;
  support_phone: string;
}

export interface CourseSummary {
  id: number;
  title: string;
  description: string;
  instructor: string;
  category: string;
  price: string;
  cover_image: string;
  is_published: boolean;
  lesson_count: number;
  completed_count?: number;
  has_access?: boolean;
  created_at: string;
}

export interface LessonItem {
  id: number;
  course_id: number;
  title: string;
  description: string;
  video_type: 'upload' | 'url' | 'sample';
  video_source: string;
  file_size: number;
  duration_label: string;
  sort_order: number;
  completed?: boolean;
  created_at: string;
}

export interface CourseDetail extends CourseSummary {
  lessons: LessonItem[];
}

export interface StudentRecord {
  id: number;
  student_code: string;
  full_name: string;
  status: 'active' | 'suspended';
  notes: string;
  all_access: boolean;
  enrolled_course_ids: number[];
  created_at: string;
  last_login_at: string | null;
}

export interface AdminOverviewStats {
  total_courses: number;
  published_courses: number;
  total_lessons: number;
  uploaded_videos_count: number;
  total_storage_bytes: number;
  total_students: number;
  active_students: number;
  total_enrollments: number;
}

export interface AuthSession {
  role: UserRole;
  token: string;
  student?: {
    id: number;
    student_code: string;
    full_name: string;
    all_access: boolean;
  };
}
