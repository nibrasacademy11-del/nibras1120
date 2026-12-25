import { Redirect } from 'expo-router';
// An old or a mistyped link opens the first screen
export default function NotFound() { return <Redirect href="/" />; }
