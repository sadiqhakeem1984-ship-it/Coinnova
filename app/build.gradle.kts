plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}
android {
    namespace = "com.coinnova.wallet"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.coinnova.wallet"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    packaging {
        resources {
            // Tuweni publishes the same non-runtime disclaimer resource in multiple modules.
            pickFirsts += "META-INF/DISCLAIMER"
            // JAR index metadata is not used at runtime and is duplicated by gRPC/Netty dependencies.
            excludes += "META-INF/INDEX.LIST"
            // Netty version metadata is duplicated across its transport and codec modules.
            excludes += "META-INF/io.netty.versions.properties"
            // Multi-release metadata duplicated by Bouncy Castle and JSpecify; not needed in the APK.
            excludes += "META-INF/versions/9/OSGI-INF/MANIFEST.MF"
        }
    }
}
dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-ktx:1.10.0")
    implementation("androidx.biometric:biometric:1.1.0")
    // Established BIP-39 mnemonic and BIP-32 hierarchical key derivation.
    implementation("org.web3j:crypto:4.12.3")
    // Official Java SDK for native TRON transaction construction and signing.
    implementation("io.github.tronprotocol:trident:1.0.0")
    androidTestImplementation("androidx.test:runner:1.6.2")
    androidTestImplementation("androidx.test.ext:junit:1.2.1")
}
