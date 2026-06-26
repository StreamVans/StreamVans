import { Redirect } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useAuth } from "@/src/context/AuthContext";
import { roleHome } from "@/src/api/client";
import { Logo } from "@/src/components/ui";
import { colors } from "@/src/theme/theme";

export default function Index() {
  const { session, loading } = useAuth();
  if (loading) {
    return (
      <View style={styles.c}>
        <Logo size={30} />
      </View>
    );
  }
  if (!session) return <Redirect href="/(auth)/welcome" />;
  return <Redirect href={roleHome(session.user.role)} />;
}

const styles = StyleSheet.create({
  c: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg },
});
