import { useLocalSearchParams } from 'expo-router';
import { GroupInfo } from '@/screens/chat';
export default function TeamChatInfo() { const { id } = useLocalSearchParams<{ id: string }>(); return <GroupInfo id={id} home="/team/programs" />; }
