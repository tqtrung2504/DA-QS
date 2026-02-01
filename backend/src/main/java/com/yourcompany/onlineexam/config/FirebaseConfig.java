package com.yourcompany.onlineexam.config;

import com.google.auth.oauth2.GoogleCredentials;
import com.google.cloud.firestore.Firestore;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.cloud.FirestoreClient;
import com.google.firebase.database.FirebaseDatabase;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Scanner;

@Configuration
public class FirebaseConfig {

    @Value("${FIREBASE_SERVICE_ACCOUNT_BASE64:}")
    private String serviceAccountBase64;

    @Value("${FIREBASE_PROJECT_ID:}")
    private String projectId;

    @Bean
    public Firestore firestore() throws IOException {
        InputStream serviceAccount;
        String finalProjectId;
        
        // Nếu có environment variable BASE64, sử dụng nó
        if (serviceAccountBase64 != null && !serviceAccountBase64.isEmpty()) {
        // Decode từ BASE64 → InputStream
        byte[] decodedBytes = Base64.getDecoder().decode(serviceAccountBase64);
            serviceAccount = new ByteArrayInputStream(decodedBytes);
            finalProjectId = projectId;
        } else {
            // Fallback: đọc từ file serviceAccountKey.json
            serviceAccount = getClass().getClassLoader().getResourceAsStream("serviceAccountKey.json");
            if (serviceAccount == null) {
                throw new IOException("Firebase service account not found. Please set FIREBASE_SERVICE_ACCOUNT_BASE64 environment variable or provide serviceAccountKey.json file.");
            }
            
            // Đọc project_id từ file JSON nếu chưa có
            if (projectId == null || projectId.isEmpty()) {
                // Parse JSON để lấy project_id
                try {
                    Scanner scanner = new Scanner(serviceAccount, StandardCharsets.UTF_8.name());
                    String jsonContent = scanner.useDelimiter("\\A").next();
                    scanner.close();
                    
                    // Extract project_id từ JSON (simple parsing)
                    int projectIdIndex = jsonContent.indexOf("\"project_id\"");
                    if (projectIdIndex != -1) {
                        int startIndex = jsonContent.indexOf("\"", projectIdIndex + 12) + 1;
                        int endIndex = jsonContent.indexOf("\"", startIndex);
                        finalProjectId = jsonContent.substring(startIndex, endIndex);
                    } else {
                        finalProjectId = "project-quiz-1c195"; // Default fallback
                    }
                    // Reset stream để đọc lại cho credentials
                    serviceAccount = new ByteArrayInputStream(jsonContent.getBytes(StandardCharsets.UTF_8));
                } catch (Exception e) {
                    finalProjectId = "project-quiz-1c195"; // Default fallback
                    // Reset stream
                    serviceAccount = getClass().getClassLoader().getResourceAsStream("serviceAccountKey.json");
                }
            } else {
                finalProjectId = projectId;
            }
        }

        FirebaseOptions options = FirebaseOptions.builder()
                .setCredentials(GoogleCredentials.fromStream(serviceAccount))
                .setDatabaseUrl("https://" + finalProjectId + "-default-rtdb.firebaseio.com")
                .setProjectId(finalProjectId)
                .build();

        if (FirebaseApp.getApps().isEmpty()) {
            FirebaseApp.initializeApp(options);
        }

        return FirestoreClient.getFirestore();
    }

    @Bean
    public FirebaseDatabase firebaseDatabase() throws IOException {
        // Đảm bảo Firestore đã được khởi tạo
        firestore();
        return FirebaseDatabase.getInstance();
    }
}
