// Nội dung thông tin từng bộ phận. Số liệu lấy từ nguồn ghi ở mục "Nguồn tư liệu".
export const PARTS = {
  de: { so: 1,
    ten: 'Đế tháp', tomtat: 'Khối gạch vuông, nhiều đường gờ, đỡ toàn bộ tháp.',
    noidung: 'Khối nền vuông bằng gạch với nhiều đường gờ chạy quanh; phía trước có bậc cấp dẫn lên cửa chính. Theo quan niệm vũ trụ Ấn Độ giáo mà người Chăm tiếp nhận, phần đế tượng trưng cho thế giới trần tục của con người.'
  },
  than: { so: 2,
    ten: 'Thân tháp', tomtat: 'Tường gạch dày, có khoang rỗng bên trong (lòng tháp).',
    noidung: 'Thân tháp hình khối vuông, xây bằng gạch đỏ nung (mỗi viên khoảng 35 × 18 × 5 cm), xếp khít với lớp kết dính rất mỏng. Tường rất dày nên bên trong chỉ có một khoang rỗng nhỏ – lòng tháp – chạy theo trục Đông – Tây để đặt tượng thờ. Thân tháp tượng trưng cho thế giới tâm linh.'
  },
  mai1: { so: 5, ten: 'Mái tầng 1', tomtat: 'Tầng mái lớn nhất.', noidung: 'Tháp chính có 4 tầng: thân tháp và 3 tầng mái. Mái tầng 1 lớn nhất, lặp lại hình dáng thân tháp ở dạng thu nhỏ, có tháp góc trang trí.' },
  mai2: { so: 6, ten: 'Mái tầng 2', tomtat: 'Thu nhỏ so với mái tầng 1.', noidung: 'Các tầng mái nhỏ dần khi lên cao, lớp lớp nhô lên gợi hình núi thiêng Meru – nơi ngự của các vị thần. Phần mái tượng trưng cho thế giới thần linh.' },
  mai3: { so: 7, ten: 'Mái tầng 3', tomtat: 'Tầng mái nhỏ nhất.', noidung: 'Tầng mái cao và nhỏ nhất. Cách thu nhỏ dần từng tầng giúp tháp vững chắc (nặng ở dưới, nhẹ ở trên) và tạo cảm giác tháp vươn cao.' },
  dinh: { so: 8, ten: 'Đỉnh tháp', tomtat: 'Khối đá biểu tượng Linga.', noidung: 'Chóp trên cùng khép lại các tầng mái, là điểm cao nhất của tháp (20,5 m tính từ chân tháp). Khối đá ở đỉnh mang biểu tượng Linga của thần Shiva.' },
  cuachinh: { so: 3, ten: 'Cửa chính', tomtat: 'Hướng Đông, vòm nhọn, khung đá.', noidung: 'Cửa thật duy nhất dẫn vào lòng tháp, quay về hướng Đông – hướng mặt trời mọc. Vòm cửa nhọn, khung cửa bằng đá có khắc bia ký. Trước cửa là tiền sảnh, nơi đặt tượng bò thần Nandin.' },
  cuagia: { so: 4, ten: 'Cửa giả', tomtat: 'Ba mặt Tây, Nam, Bắc.', noidung: 'Ba mặt Tây, Nam, Bắc làm cửa giả – trông giống cửa thật nhưng không đi vào được – giúp tháp cân đối cả bốn phía.' },
  thapgoc: { so: 9, ten: 'Tháp góc', tomtat: 'Các tháp trang trí nhỏ ở góc mái.', noidung: 'Các tháp nhỏ đặt ở góc thân tháp và góc từng tầng mái, là mô hình thu nhỏ của chính ngôi tháp, làm cho tháp thêm bề thế và vươn cao.' },
  shiva: { so: 10, ten: 'Phù điêu Shiva', tomtat: 'Thần Shiva sáu tay múa trên cửa chính.', noidung: 'Phía trên cửa chính có phù điêu thần Shiva sáu tay đang múa – vị thần tối cao được thờ trong tháp trước khi người Chăm thờ vua Po Klong Garai.' },
  tusi: { so: 11, ten: 'Phù điêu tu sĩ', tomtat: 'Hình tu sĩ trong tư thế cầu nguyện.', noidung: 'Hình tu sĩ trong tư thế cầu nguyện được chạm trên tường tháp, thể hiện đời sống tôn giáo của cư dân Chăm. (Vị trí trên mô hình mang tính minh họa.)' },
  hoavan: { so: 12, ten: 'Hoa văn trang trí', tomtat: 'Cánh sen, linh vật, họa tiết móc xoắn.', noidung: 'Các đường gờ, trụ ốp được trang trí bằng hoa văn cánh sen, hình linh vật và họa tiết móc xoắn – nét đặc trưng của nghệ thuật chạm gạch Chăm.' },
  long: {
    tomtat: 'Không gian nhỏ bên trong thân tháp, chạy Đông – Tây; nơi thờ tượng vua Po Klong Garai.',
    ten: 'Lòng tháp (phòng thờ)',
    noidung: 'Không gian bên trong thân tháp, hình chữ nhật chạy Đông – Tây. Nơi đây thờ tượng vua Po Klong Garai (Mukhalinga) – khuôn mặt nhà vua gắn trên bệ Linga – Yoni, được công nhận Bảo vật quốc gia năm 2024. Tượng này chưa có trong mô hình.'
  },
  bo: {
    tomtat: 'Vật cưỡi của thần Shiva, biểu tượng nông nghiệp sung túc; đặt ở tiền sảnh tháp.',
    ten: 'Tượng bò thần Nandin',
    noidung: 'Nandin là vật cưỡi của thần Shiva, đồng thời là biểu tượng cho sự sung túc của nông nghiệp. Tượng đặt ở tiền sảnh tháp chính; nông dân thường đặt rau tươi, lá thơm, trầu cau trước mõm bò để cầu mùa màng tốt.'
  },
  mam: {
    tomtat: 'Lễ vật dâng thần và vua Po Klong Garai trong lễ Mở cửa tháp, lễ Katê.',
    ten: 'Mâm lễ vật',
    noidung: 'Lễ vật dâng lên thần linh và vua thần Po Klong Garai trong các lễ hội như lễ Mở cửa tháp, lễ Katê. Trên mâm thường có nhang, rượu, trầu cau, bánh trái.'
  },
  linhvat: {
    tomtat: 'Tượng linh vật bằng đá đặt trong tháp (mô hình minh họa).',
    ten: 'Linh vật (tượng mẫu)',
    noidung: 'Tượng linh vật bằng đá đặt trong tháp, minh họa cho các tượng thờ, linh vật trong đền tháp Chăm. Đây là mô hình mẫu, hình dáng mang tính minh họa.'
  },
  nen: {
    tomtat: 'Đỉnh đồi Trầu, phường Đô Vinh, Khánh Hòa (trước thuộc Ninh Thuận).',
    ten: 'Đồi Trầu',
    noidung: 'Quần thể tháp nằm trên đỉnh đồi Trầu (tiếng Chăm: Mbuen Hala), phường Đô Vinh, tỉnh Khánh Hòa (trước đây thuộc Ninh Thuận). Đền tháp Chăm thường xây trên đồi cao, cửa chính quay về hướng Đông.'
  },
  cay: {
    tomtat: 'Cây xanh minh họa cảnh quan khô nóng vùng Phan Rang.',
    ten: 'Cây xanh',
    noidung: 'Cây xanh minh họa cảnh quan trên đồi Trầu. Vùng Phan Rang nắng nóng, ít mưa nên cây cối thưa, đất khô.'
  }
};

export const LIST = {
  thap: ['de', 'than', 'cuachinh', 'cuagia', 'mai1', 'mai2', 'mai3', 'dinh', 'thapgoc', 'shiva', 'tusi', 'hoavan'],
  trong: ['long', 'bo', 'mam', 'linhvat'],
};
